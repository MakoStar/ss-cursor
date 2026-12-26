import argparse
import hashlib
import os
import struct
import subprocess
import sys
import time
from pathlib import Path


class ThemeSwitchConfig:
    """主题切换配置常量"""

    KEY = b'&^^%#$#_$!@![]<_>?GHBFR_7481SDR_'
    MAGIC = 0x5241421A
    ROOT = Path(__file__).resolve().parents[1]
    ARCHIVE_REL = Path('Persistent_Store/Tables/data.arcx')
    DOWNLOADED_ARCX = ROOT / 'output' / 'bundles' / 'data.arcx'
    FETCH_SCRIPT = ROOT / 'scripts' / 'fetch.mjs'
    BACKUP_SUFFIX = '.disabale'
    CONFIG_HASH = 0x1803722DDC14EFAD
    THEMES = {
        'default': ('', ''),
        '2025christmas': ('2025Christmas/P_Main_Christmas', '2025Christmas/P_Slide_Christmas'),
        '2026christmas': ('2026Christmas/P_Main_Christmas', '2026Christmas/P_Slide_Christmas'),
        '2026newyear': ('2026NewYear/P_Main_NewYear', '2026NewYear/P_Slide_NewYear'),
        '2026summer': ('2026Summer/P_Main_Summer', '2026Summer/P_Slide_Summer'),
    }
    ALIASES = {
        'default': 'default', '默认': 'default',
        '2025christmas': '2025christmas', 'christmas2025': '2025christmas', '圣诞2025': '2025christmas',
        '2026christmas': '2026christmas', 'christmas2026': '2026christmas', '圣诞2026': '2026christmas',
        '2026newyear': '2026newyear', 'newyear2026': '2026newyear', '新年2026': '2026newyear',
        '2026summer': '2026summer', 'summer2026': '2026summer', '夏日2026': '2026summer',
    }


class Xxtea:
    """XXTEA 加密解密"""

    @staticmethod
    def mix(s, y, z, p, e, k):
        """计算混合值"""
        a = (((z >> 5) ^ (y << 2)) + ((y >> 3) ^ (z << 4))) & 0xFFFFFFFF
        b = ((s ^ y) + (k[(p & 3) ^ e] ^ z)) & 0xFFFFFFFF
        return a ^ b

    @classmethod
    def decrypt(cls, data, key):
        """解密数据块"""
        words = (len(data) + 3) // 4
        padded = data + b'\0' * (words * 4 - len(data))
        v = list(struct.unpack('<' + 'I' * words, padded))
        k = struct.unpack('<4I', (key + b'\0' * 16)[:16])
        n = words - 1
        if n < 1:
            return data
        y = v[0]
        s = (6 + 52 // words) * 0x9E3779B9 & 0xFFFFFFFF
        while s:
            e = (s >> 2) & 3
            for p in range(n, 0, -1):
                z = v[p - 1]
                v[p] = (v[p] - cls.mix(s, y, z, p, e, k)) & 0xFFFFFFFF
                y = v[p]
            z = v[n]
            v[0] = (v[0] - cls.mix(s, y, z, 0, e, k)) & 0xFFFFFFFF
            y = v[0]
            s = (s - 0x9E3779B9) & 0xFFFFFFFF
        m = v[n]
        return b''.join(struct.pack('<I', w) for w in v[:n])[:m]

    @classmethod
    def encrypt(cls, data, key):
        """加密数据块"""
        if not data:
            return data
        words = (len(data) + 3) // 4
        padded = data + b'\0' * (words * 4 - len(data))
        v = list(struct.unpack('<' + 'I' * words, padded))
        v.append(len(data))
        total = len(v)
        k = struct.unpack('<4I', (key + b'\0' * 16)[:16])
        z = v[total - 1]
        s = 0
        q = 6 + 52 // total
        while q > 0:
            q -= 1
            s = (s + 0x9E3779B9) & 0xFFFFFFFF
            e = (s >> 2) & 3
            for p in range(total - 1):
                y = v[p + 1]
                z = v[p] = (v[p] + cls.mix(s, y, z, p, e, k)) & 0xFFFFFFFF
            y = v[0]
            p = total - 1
            z = v[p] = (v[p] + cls.mix(s, y, z, p, e, k)) & 0xFFFFFFFF
        return struct.pack('<' + 'I' * total, *v)


class StreamCodec:
    """归档流编解码"""

    @staticmethod
    def load_lz4():
        """加载 lz4 模块"""
        try:
            import lz4.block
            return lz4.block
        except ImportError:
            print('Missing Python module lz4: pip install lz4')
            sys.exit(1)

    @staticmethod
    def decode(lz4, data, origin_size, compressed, encrypted):
        """解码归档流"""
        if encrypted:
            data = bytes(b ^ ThemeSwitchConfig.KEY[i % len(ThemeSwitchConfig.KEY)] for i, b in enumerate(data))
        if compressed:
            data = lz4.decompress(data, uncompressed_size=origin_size)
        return data

    @staticmethod
    def encode(lz4, data, compressed, encrypted):
        """编码归档流"""
        if compressed:
            data = lz4.compress(data, store_size=False)
        if encrypted:
            data = bytes(b ^ ThemeSwitchConfig.KEY[i % len(ThemeSwitchConfig.KEY)] for i, b in enumerate(data))
        return data


class ConfigTable:
    """Config 表编解码"""

    @staticmethod
    def read_varint(data, off):
        """读取变长整数"""
        val = 0
        shift = 0
        while True:
            c = data[off]
            off += 1
            val |= (c & 0x7F) << shift
            if c < 0x80:
                return val, off
            shift += 7

    @staticmethod
    def write_varint(val):
        """写入变长整数"""
        out = bytearray()
        while True:
            c = val & 0x7F
            val >>= 7
            if val:
                out.append(c | 0x80)
            else:
                out.append(c)
                return bytes(out)

    @classmethod
    def parse_rows(cls, blob):
        """解析 Config 表行"""
        assert struct.unpack_from('<I', blob, 0)[0] == 234324
        off = 4
        vlen = struct.unpack_from('<H', blob, off)[0]
        off += 2 + vlen
        prefix = blob[:off + 2]
        off += 2
        count = struct.unpack_from('<I', blob, off)[0]
        off += 4
        rows = []
        for _ in range(count):
            kl = struct.unpack_from('<H', blob, off)[0]
            off += 2
            key = blob[off:off + kl]
            off += kl
            rl = struct.unpack_from('<H', blob, off)[0]
            off += 2
            row = blob[off:off + rl]
            off += rl
            rows.append((key, row))
        assert off == len(blob)
        return prefix, count, rows

    @classmethod
    def row_value(cls, key, row):
        """读取行字段值"""
        assert row[0] == 0x0A
        id_len, pos = cls.read_varint(row, 1)
        assert row[pos:pos + id_len] == key
        pos += id_len
        if pos >= len(row):
            return ''
        assert row[pos] == 0x12
        val_len, pos = cls.read_varint(row, pos + 1)
        return row[pos:pos + val_len].decode('utf-8')

    @classmethod
    def build_row(cls, key, value):
        """生成指定行"""
        return b'\x0a' + cls.write_varint(len(key)) + key + b'\x12' + cls.write_varint(len(value)) + value

    @classmethod
    def set_row(cls, rows, key, value):
        """设置 Config 行值"""
        found = False
        out = []
        for k, row in rows:
            if k == key:
                cls.row_value(k, row)
                out.append((k, cls.build_row(k, value)))
                found = True
            else:
                out.append((k, row))
        assert found, key.decode()
        return out

    @staticmethod
    def build(prefix, count, rows):
        """重建 Config 表"""
        out = bytearray(prefix)
        out += struct.pack('<I', count)
        for k, row in rows:
            out += struct.pack('<H', len(k)) + k + struct.pack('<H', len(row)) + row
        return bytes(out)


class ArchiveCodec:
    """arcx 归档读写"""

    def __init__(self, lz4):
        self.lz4 = lz4

    def read_archive(self, raw):
        """读取归档头"""
        magic, version, flag, origin_size, size, count = struct.unpack_from('<6I', raw, 0)
        assert magic == ThemeSwitchConfig.MAGIC and version == 102, 'Unsupported arcx format'
        hdr_enc = bool(flag & 0x10)
        hdr_comp = bool(flag & 0x01)
        blk_enc = bool(flag & 0x1000)
        blk_comp = bool(flag & 0x100)
        hdr = StreamCodec.decode(self.lz4, raw[24:24 + size], origin_size, hdr_comp, hdr_enc)
        assert len(hdr) == count * 20
        entries = [struct.unpack_from('<QIII', hdr, i * 20) for i in range(count)]
        return flag, hdr_comp, hdr_enc, blk_comp, blk_enc, entries

    def find_config_block(self, raw, blk_comp, blk_enc, entries, key):
        """找到 Config 表块"""
        order = sorted(range(len(entries)), key=lambda i: entries[i][0] != ThemeSwitchConfig.CONFIG_HASH)
        for idx in order:
            _, off, orig, sz = entries[idx]
            stored = raw[off:off + sz]
            dec = StreamCodec.decode(self.lz4, stored, orig, blk_comp, blk_enc)
            plain = Xxtea.decrypt(dec, key)
            if b'TouchEffect_Main' in plain:
                return idx, plain
        raise RuntimeError('Config table not found')

    def read_current_theme(self, raw):
        """读取当前主题"""
        _, _, _, blk_comp, blk_enc, entries = self.read_archive(raw)
        key = hashlib.md5(struct.pack('<I', 0xFF * 0xFF)).digest()
        _, plain = self.find_config_block(raw, blk_comp, blk_enc, entries, key)
        _, _, rows = ConfigTable.parse_rows(plain)
        values = {}
        for k, row in rows:
            if k in (b'TouchEffect_Main', b'TouchEffect_Slide'):
                values[k.decode()] = ConfigTable.row_value(k, row)
        return values.get('TouchEffect_Main', ''), values.get('TouchEffect_Slide', '')

    def patch_archive(self, raw, main_value, slide_value):
        """写入主题配置"""
        flag, hdr_comp, hdr_enc, blk_comp, blk_enc, entries = self.read_archive(raw)
        key = hashlib.md5(struct.pack('<I', 0xFF * 0xFF)).digest()
        cfg_idx, cfg_plain = self.find_config_block(raw, blk_comp, blk_enc, entries, key)
        prefix, rcount, rows = ConfigTable.parse_rows(cfg_plain)
        rows = ConfigTable.set_row(rows, b'TouchEffect_Main', main_value.encode('utf-8'))
        rows = ConfigTable.set_row(rows, b'TouchEffect_Slide', slide_value.encode('utf-8'))
        new_plain = ConfigTable.build(prefix, rcount, rows)
        new_enc = Xxtea.encrypt(new_plain, key)
        assert Xxtea.decrypt(new_enc, key) == new_plain
        new_cfg_stored = StreamCodec.encode(self.lz4, new_enc, blk_comp, blk_enc)
        blocks = []
        for idx, (h, off, orig, sz) in enumerate(entries):
            if idx == cfg_idx:
                blocks.append((h, new_cfg_stored, len(new_enc)))
            else:
                blocks.append((h, raw[off:off + sz], orig))
        body = b''.join(stored for _, stored, _ in blocks)
        header_size = len(entries) * 20
        base = 24 + max(4096, header_size + 4096)
        pos = base
        new_entries = []
        for h, stored, orig in blocks:
            new_entries.append((h, pos, orig, len(stored)))
            pos += len(stored)
        new_hdr = b''.join(struct.pack('<QIII', *e) for e in new_entries)
        hdr_stream = StreamCodec.encode(self.lz4, new_hdr, hdr_comp, hdr_enc)
        assert 24 + len(hdr_stream) <= base
        padding = b'\0' * (base - 24 - len(hdr_stream))
        head = struct.pack('<6I', ThemeSwitchConfig.MAGIC, 102, flag, header_size, len(hdr_stream), len(entries))
        return head + hdr_stream + padding + body


class ThemeSwitcher:
    """主题切换工具"""

    def __init__(self, game_dir=None):
        self.codec = None
        self.game_dir = Path(game_dir).resolve() if game_dir else None

    def require_game_dir(self):
        """校验并返回游戏目录"""
        if self.game_dir is None:
            raise RuntimeError('Game directory required: pass --game-dir')
        return self.game_dir

    def ensure_codec(self):
        """延迟加载归档编解码器"""
        if self.codec is None:
            self.codec = ArchiveCodec(StreamCodec.load_lz4())
        return self.codec

    def backup_path(self, archive):
        """计算原地备份路径"""
        return archive.with_name(archive.name + ThemeSwitchConfig.BACKUP_SUFFIX)

    def fetch_archive(self):
        """通过 ResourceFetcher 下载 data.arcx"""
        print('Downloading data.arcx with ResourceFetcher')
        try:
            subprocess.run(
                ['node', str(ThemeSwitchConfig.FETCH_SCRIPT), '--arcx'],
                cwd=str(ThemeSwitchConfig.ROOT),
                check=True,
            )
        except (OSError, subprocess.CalledProcessError) as err:
            raise RuntimeError(f'ResourceFetcher download failed: {err}')
        archive = ThemeSwitchConfig.DOWNLOADED_ARCX
        if not archive.exists():
            raise RuntimeError(f'Downloaded archive missing: {archive}')
        print(f'Downloaded: {archive}')
        return archive

    def target_archive(self, archive_arg, auto_fetch=True):
        """确定目标归档路径"""
        if archive_arg:
            return Path(archive_arg).resolve()
        if self.game_dir is not None:
            game = self.game_dir / ThemeSwitchConfig.ARCHIVE_REL
            if game.exists() or self.backup_path(game).exists():
                return game
        downloaded = ThemeSwitchConfig.DOWNLOADED_ARCX
        if downloaded.exists() or self.backup_path(downloaded).exists():
            return downloaded
        if auto_fetch:
            return self.fetch_archive()
        return game

    def write_temp(self, archive, data):
        """写入临时归档文件"""
        temp = archive.with_name(archive.name + '.new')
        temp.write_bytes(data)
        return temp

    def commit_temp(self, temp, archive):
        """替换目标归档文件"""
        try:
            os.replace(temp, archive)
        except PermissionError:
            raise RuntimeError('Cannot replace archive: close game first')

    def stop_game(self):
        """关闭游戏"""
        self.require_game_dir()
        check = subprocess.run(['tasklist', '/FI', 'IMAGENAME eq xtlr.exe'], capture_output=True, text=True, errors='ignore')
        if 'xtlr.exe' not in check.stdout.lower():
            return
        subprocess.run(['taskkill', '/IM', 'xtlr.exe'], capture_output=True)
        for _ in range(10):
            time.sleep(1)
            check = subprocess.run(['tasklist', '/FI', 'IMAGENAME eq xtlr.exe'], capture_output=True, text=True, errors='ignore')
            if 'xtlr.exe' not in check.stdout.lower():
                print('Game closed')
                return
        subprocess.run(['taskkill', '/IM', 'xtlr.exe', '/F'], capture_output=True)
        time.sleep(1)
        print('Game closed')

    def start_game(self):
        """启动游戏"""
        game_dir = self.require_game_dir()
        exe = game_dir / 'xtlr.exe'
        if not exe.exists():
            raise RuntimeError(f'Game executable not found: {exe}')
        subprocess.Popen([str(exe)], cwd=str(game_dir), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        print('Game launched')

    def theme_name(self, main_value, slide_value):
        """匹配主题名"""
        for name, pair in ThemeSwitchConfig.THEMES.items():
            if pair == (main_value, slide_value):
                return name
        return 'custom'

    def status(self, archive_arg):
        """输出当前主题状态"""
        archive = self.target_archive(archive_arg)
        backup = self.backup_path(archive)
        source = archive if archive.exists() else backup
        if not source.exists():
            raise RuntimeError(f'Archive not found: {archive}')
        raw = source.read_bytes()
        main_value, slide_value = self.ensure_codec().read_current_theme(raw)
        print(f'Archive: {archive}')
        print(f'Main: {main_value}')
        print(f'Slide: {slide_value}')
        print(f'Theme: {self.theme_name(main_value, slide_value)}')
        if backup.exists():
            print(f'Backup: {backup}')

    def list_themes(self):
        """输出可用主题"""
        for name, pair in ThemeSwitchConfig.THEMES.items():
            print(f'{name}: {pair[0]} / {pair[1]}')

    def switch(self, theme_key, archive_arg, restart):
        """切换游戏主题"""
        name = ThemeSwitchConfig.ALIASES.get(theme_key.lower())
        if name is None:
            print(f'Unknown theme: {theme_key}')
            print('Available themes: ' + ' '.join(ThemeSwitchConfig.THEMES))
            sys.exit(1)
        archive = self.target_archive(archive_arg)
        backup = self.backup_path(archive)
        source = backup if backup.exists() else archive
        if not source.exists():
            raise RuntimeError(f'Archive not found: {archive}')
        if restart:
            self.stop_game()
        codec = self.ensure_codec()
        main_value, slide_value = ThemeSwitchConfig.THEMES[name]
        patched = codec.patch_archive(source.read_bytes(), main_value, slide_value)
        temp = self.write_temp(archive, patched)
        if not backup.exists():
            os.replace(archive, backup)
            print(f'Backup: {backup}')
        self.commit_temp(temp, archive)
        check_main, check_slide = codec.read_current_theme(patched)
        assert (check_main, check_slide) == (main_value, slide_value)
        print(f'Theme switched: {name}')
        print(f'Main: {main_value}')
        print(f'Slide: {slide_value}')
        print(f'Archive: {archive}')
        if restart:
            self.start_game()
        else:
            print('Restart game to apply theme')

    def restore(self, archive_arg, restart):
        """还原原始归档"""
        archive = self.target_archive(archive_arg, auto_fetch=False)
        backup = self.backup_path(archive)
        if not backup.exists():
            raise RuntimeError(f'No backup archive found: {backup}')
        if restart:
            self.stop_game()
        data = backup.read_bytes()
        temp = self.write_temp(archive, data)
        self.commit_temp(temp, archive)
        backup.unlink()
        main_value, slide_value = self.ensure_codec().read_current_theme(data)
        print(f'Archive restored: {archive}')
        print(f'Main: {main_value}')
        print(f'Slide: {slide_value}')
        if restart:
            self.start_game()
        else:
            print('Restart game to apply theme')


class ThemeSwitchCli:
    """命令行入口"""

    def build_parser(self):
        """构建参数解析器"""
        parser = argparse.ArgumentParser(description='Switch StellaSora in-game touch effect theme')
        parser.add_argument('--game-dir', help='StellaSora game directory')
        parser.add_argument('--archive', help='Override data.arcx path')
        sub = parser.add_subparsers(dest='command', required=True)
        sub.add_parser('list')
        sub.add_parser('status')
        p_switch = sub.add_parser('switch')
        p_switch.add_argument('theme')
        p_switch.add_argument('--restart', action='store_true')
        p_restore = sub.add_parser('restore')
        p_restore.add_argument('--restart', action='store_true')
        return parser

    def run(self, argv=None):
        """执行命令"""
        args = self.build_parser().parse_args(argv)
        switcher = ThemeSwitcher(args.game_dir)
        if args.command == 'list':
            switcher.list_themes()
        elif args.command == 'status':
            switcher.status(args.archive)
        elif args.command == 'switch':
            switcher.switch(args.theme, args.archive, args.restart)
        elif args.command == 'restore':
            switcher.restore(args.archive, args.restart)


if __name__ == '__main__':
    ThemeSwitchCli().run()
