#!/usr/bin/env python3
import hashlib
import json
from pathlib import Path
import UnityPy

YAML_SPECIAL = set(":\n{}[]#&*?|-<>!%@`'\",")
BLOCK_TYPES = (dict, list, tuple)


class ExtractorConfig:
    """提取配置常量"""

    # 主界面 bundle 相对路径
    UI_BUNDLE_REL = "output/bundles/ui_commonex.unity3d"
    # 默认主题 bundle 相对路径
    DATA_BUNDLE_REL = "output/bundles/data.unity3d"
    # unity 资源导出目录
    OUT_REL = "output/unity"
    # 脚本输出数据目录
    DATA_REL = "assets"
    # 节庆主题容器前缀
    THEME_PREFIX = "assets/assetbundles/ui/commonex/toucheffect/"
    # 默认主题对象来源文件
    DEFAULT_FILES = {"sharedassets0.assets", "resources.assets"}
    # 默认点击 prefab 文件与对象 id
    DEFAULT_MAIN = ("sharedassets0.assets", 401, "P_Main", "click")
    # 默认拖尾 prefab 文件与对象 id
    DEFAULT_SLIDE = ("sharedassets0.assets", 402, "P_Slide", "trail")
    # 默认界面 prefab 文件与对象 id
    DEFAULT_UI = ("resources.assets", 2864, "TouchEffectUI", "ui")
    # 默认主题 prefab 列表
    DEFAULT_PREFABS = [DEFAULT_MAIN, DEFAULT_SLIDE, DEFAULT_UI]
    # 目标 shader 名称
    SHADER_NAME = "Game/Particles/Common/General"
    # 目标 shader 导出键
    SHADER_KEY = "Assets/Shader/Game_Particles_Common_General.shader"
    # 目标 shader 资产文件名
    SHADER_ASSET = "Game_Particles_Common_General.asset"
    # 提取包版本信息
    UNITY_VERSION = "2022.3.62f2"
    # 触发基础配置
    TOUCH_EFFECT = {
        # 点击特效最大数量
        "maxClick": 7,
        # 点击特效生命周期
        "fxLifeTime": 1.0,
        # 点击特效销毁时间
        "fxDestroyTime": 10.0,
        # 游戏光标贴图名称
        "cursor": "cursur.png",
        # 画布排序层级
        "canvasSortingOrder": 32767,
        # 特效容器名称列表
        "containers": ["Drag", "Touch"],
    }


class Extractor(ExtractorConfig):
    def __init__(self, root=None):
        """初始化路径与共享 guid"""
        self.root = root or Path(__file__).resolve().parents[1]
        self.ui_bundle = self.root / self.UI_BUNDLE_REL
        self.data_bundle = self.root / self.DATA_BUNDLE_REL
        self.out_dir = self.root / self.OUT_REL
        self.data_dir = self.root / self.DATA_REL
        self.shader_guid = self.guid_for(self.SHADER_KEY)
        self.themes = {}

    def guid_for(self, key):
        """生成资源 guid"""
        return hashlib.md5(key.encode("utf-8")).hexdigest()

    def yaml_header(self):
        """yaml 文档头"""
        return "%YAML 1.1\n%TAG !u! tag:unity3d.com,2011:\n"

    def yaml_scalar(self, value):
        """规范化 yaml 标量"""
        if value is None:
            return ""
        if isinstance(value, bool):
            return "true" if value else "false"
        if isinstance(value, (int, float)):
            return str(value)
        if value == "" or YAML_SPECIAL.intersection(value):
            return json.dumps(value, ensure_ascii=False)
        return value

    def yaml_value(self, value, indent, ref_map, src_file, key=""):
        """输出 yaml 字段"""
        pad = " " * indent
        if isinstance(value, dict):
            if set(value) == {"m_FileID", "m_PathID"}:
                return f"{pad}{self.yaml_ref(value, ref_map, src_file, key)}"
            return self.yaml_block(value.items(), indent, ref_map, src_file, key) if value else "{}"
        if isinstance(value, (list, tuple)):
            return self.yaml_block(((key, v) for v in value), indent, ref_map, src_file, key, True) if value else "[]"
        return self.yaml_scalar(value)

    def yaml_block(self, pairs, indent, ref_map, src_file, key, is_list=False):
        """输出 yaml 集合块"""
        pad = " " * indent
        lines = []
        for k, v in pairs:
            head = f"{pad}-" if is_list else f"{pad}{k}:"
            child_key = key if is_list else k
            if isinstance(v, BLOCK_TYPES) and v:
                lines.append(head)
                lines.append(self.yaml_value(v, indent + 2, ref_map, src_file, child_key))
            else:
                text = self.yaml_value(v, indent + 2, ref_map, src_file, child_key).lstrip()
                lines.append(f"{head} {text}")
        return "\n".join(lines)

    def yaml_ref(self, value, ref_map, src_file, key=""):
        """输出 yaml 引用"""
        if key == "m_Shader":
            return f"{{fileID: 4800000, guid: {self.shader_guid}, type: 2}}"
        if value.get("m_FileID", 0) != 0 or value.get("m_PathID", 0) == 0:
            return "{fileID: 0}"
        path_id = value["m_PathID"]
        target = ref_map.get((src_file, path_id))
        if target is None:
            return f"{{fileID: {path_id}}}"
        dest_file, dest_id, dest_type, origin_file, _ = target
        if origin_file == src_file:
            return f"{{fileID: {dest_id}}}"
        return f"{{fileID: {dest_id}, guid: {self.guid_for(dest_file)}, type: {dest_type}}}"

    def object_yaml(self, obj, tree, ref_map):
        """序列化单个对象"""
        header = f"--- !u!{obj.class_id} &{obj.path_id}\n{obj.type.name}:"
        body = self.yaml_value(tree, 2, ref_map, obj.assets_file.name)
        return f"{header}\n{body}\n"

    def write_meta(self, path, asset_type, rel_key):
        """写入 unity meta 文件"""
        meta = path.with_suffix(path.suffix + ".meta")
        lines = [
            "fileFormatVersion: 2",
            f"guid: {self.guid_for(rel_key)}",
            "timeCreated: 1791511520",
            "licenseType: Free",
            f"{asset_type}:",
            "  externalObjects: {}",
            "  mainObjectFileID: 0",
            "  userData:",
            "  assetBundleName:",
            "  assetBundleVariant:",
        ]
        meta.write_text("\n".join(lines) + "\n", encoding="utf-8")

    def collect(self, env, files=None, prefix=None):
        """收集资源对象与树"""
        result = []
        for obj in env.objects:
            if files and obj.assets_file.name not in files:
                continue
            container = (obj.container or "").lower()
            if prefix and not container.startswith(prefix):
                continue
            try:
                result.append((obj, obj.read_typetree()))
            except Exception:
                continue
        return result

    def virtual_path(self, obj, tree):
        """推导资源虚拟路径"""
        if obj.container:
            return obj.container.replace("\\", "/")
        name = tree.get("m_Name") or str(obj.path_id)
        return f"Assets/Extracted/{obj.assets_file.name}/{obj.type.name}/{name}"

    def build_ref_map(self, entries):
        """建立对象引用映射"""
        ref_map = {}
        for obj, tree in entries:
            typ = 2 if obj.type.name in ("Material", "MonoScript", "Shader") else 3
            key = (obj.assets_file.name, obj.path_id)
            ref_map[key] = (
                self.virtual_path(obj, tree),
                obj.path_id,
                typ,
                obj.assets_file.name,
                tree.get("m_Name") or "",
            )
        return ref_map

    def add_node(self, pid, by_id, visited, out):
        """添加子树节点"""
        if pid in visited or pid not in by_id:
            return False
        visited.add(pid)
        out.append(by_id[pid])
        return True

    def add_go_components(self, gid, by_id, visited, out):
        """添加对象全部组件"""
        self.add_node(gid, by_id, visited, out)
        if gid not in by_id:
            return []
        comps = [c["component"]["m_PathID"] for c in by_id[gid][1].get("m_Component", [])]
        for cid in comps:
            self.add_node(cid, by_id, visited, out)
        return comps

    def walk_transform(self, tid, by_id, visited, out):
        """遍历变换子树"""
        self.add_node(tid, by_id, visited, out)
        if tid not in by_id:
            return
        tree = by_id[tid][1]
        gid = tree.get("m_GameObject", {}).get("m_PathID")
        if gid:
            self.add_go_components(gid, by_id, visited, out)
        for child in tree.get("m_Children", []):
            self.walk_transform(child["m_PathID"], by_id, visited, out)

    def subtree(self, entries, file_name, root_id):
        """提取对象依赖子树"""
        by_id = {o.path_id: (o, t) for o, t in entries if o.assets_file.name == file_name}
        root = by_id.get(root_id)
        if root is None:
            return []
        visited, out = set(), []
        kind = root[0].type.name
        if kind == "GameObject":
            comps = self.add_go_components(root_id, by_id, visited, out)
            for cid in comps:
                comp_kind = by_id[cid][0].type.name if cid in by_id else ""
                if comp_kind in ("Transform", "RectTransform"):
                    self.walk_transform(cid, by_id, visited, out)
        elif kind in ("Transform", "RectTransform"):
            self.walk_transform(root_id, by_id, visited, out)
        else:
            self.add_node(root_id, by_id, visited, out)
        return out

    def resolve_texture(self, ref_map, src_file, ref):
        """解析材质贴图名称"""
        target = ref_map.get((src_file, ref.get("m_PathID", 0)))
        if ref.get("m_FileID", 0) != 0 or target is None:
            target = ref_map.get(("sharedassets0.assets", ref.get("m_PathID", 0)))
        if target is None:
            return None
        return f"{target[4]}.png" if target[4] else Path(target[0]).name

    def material_info(self, tree, ref_map, src_file, path_id=0):
        """读取材质参数"""
        saved = tree.get("m_SavedProperties", {})
        textures = {
            key: self.resolve_texture(ref_map, src_file, val.get("m_Texture", {}))
            for key, val in saved.get("m_TexEnvs", [])
        }
        return {
            "name": tree.get("m_Name"),
            "pathId": path_id,
            "shader": tree.get("m_Shader"),
            "keywords": tree.get("m_ValidKeywords", []),
            "floats": dict(saved.get("m_Floats", [])),
            "colors": dict(saved.get("m_Colors", [])),
            "textures": textures,
            "mainTexture": textures.get("_MainTex"),
        }

    def render_order(self, tr_map, ps_map):
        """按层级计算渲染顺序"""
        by_go = {ps.get("m_GameObject", {}).get("m_PathID"): pid for pid, ps in ps_map.items()}
        order = []

        def walk(tid):
            """递归遍历变换层级"""
            tree = tr_map.get(tid)
            if not tree:
                return
            go_id = tree.get("m_GameObject", {}).get("m_PathID")
            if go_id in by_go:
                order.append(by_go[go_id])
            for child in tree.get("m_Children", []):
                walk(child.get("m_PathID"))

        ids = set(tr_map)
        roots = [pid for pid, t in tr_map.items() if t.get("m_Father", {}).get("m_PathID", 0) not in ids]
        for root_id in sorted(roots):
            walk(root_id)
        order.extend(pid for pid in sorted(ps_map) if pid not in order)
        return order

    def classify_prefab(self, objects):
        """按类型归类 prefab 对象"""
        maps = {k: {} for k in ("go", "tr", "ps", "mb", "rend")}
        for obj, tree in objects:
            kind, pid = obj.type.name, obj.path_id
            if kind == "GameObject":
                maps["go"][pid] = tree
            elif kind == "ParticleSystem":
                maps["ps"][pid] = tree
            elif kind == "ParticleSystemRenderer":
                maps["rend"][tree.get("m_GameObject", {}).get("m_PathID")] = tree
            elif kind == "MonoBehaviour":
                maps["mb"][pid] = tree
            elif kind in ("Transform", "RectTransform"):
                maps["tr"][pid] = tree
        return maps["go"], maps["tr"], maps["ps"], maps["mb"], maps["rend"]

    def prefab_systems(self, go_map, tr_map, ps_map, rend_map):
        """构建粒子系统列表"""
        systems = []
        for pid in self.render_order(tr_map, ps_map):
            ps = ps_map[pid]
            go_id = ps.get("m_GameObject", {}).get("m_PathID")
            go = go_map.get(go_id, {})
            systems.append({
                "name": go.get("m_Name", ""),
                "pathId": pid,
                "active": go.get("m_IsActive", True),
                "system": ps,
                "renderer": rend_map.get(go_id, {}),
            })
        return systems

    def prefab_materials(self, objects, ref_map, src_file):
        """构建 prefab 材质表"""
        materials = {}
        for obj, tree in objects:
            if obj.type.name != "Material":
                continue
            info = self.material_info(tree, ref_map, src_file)
            materials[info["name"]] = info
        return materials

    def prefab_hierarchy(self, tr_map):
        """构建 prefab 层级"""
        return [
            {
                "name": t.get("m_Name"),
                "pathId": pid,
                "children": [c["m_PathID"] for c in t.get("m_Children", [])],
            }
            for pid, t in tr_map.items()
        ]

    def find_scale(self, mb_map):
        """查找缩放参数"""
        return next((mb["m_Scale3D"] for mb in mb_map.values() if "m_Scale3D" in mb), None)

    def parse_prefab(self, objects, ref_map, src_file, name, kind):
        """解析 prefab 结构"""
        go_map, tr_map, ps_map, mb_map, rend_map = self.classify_prefab(objects)
        return {
            "name": name,
            "kind": kind,
            "scale3D": self.find_scale(mb_map),
            "systems": self.prefab_systems(go_map, tr_map, ps_map, rend_map),
            "materials": self.prefab_materials(objects, ref_map, src_file),
            "hierarchy": self.prefab_hierarchy(tr_map),
            "objectCount": len(objects),
        }

    def write_prefab(self, objects, dest, ref_map, stem):
        """写入 prefab 文件"""
        dest.mkdir(parents=True, exist_ok=True)
        path = dest / f"{stem}.prefab"
        body = self.yaml_header() + "".join(self.object_yaml(o, t, ref_map) for o, t in objects)
        path.write_text(body, encoding="utf-8")
        rel_key = str(path.relative_to(self.out_dir)).replace("\\", "/")
        self.write_meta(path, "PrefabImporter", rel_key)

    def export_texture(self, obj, tree, dest, rel_key):
        """导出贴图资源"""
        dest.mkdir(parents=True, exist_ok=True)
        img = obj.read().image
        if img is None:
            return None
        path = dest / f"{tree['m_Name']}.png"
        img.save(path)
        self.write_meta(path, "TextureImporter", rel_key)
        return path

    def export_material(self, obj, tree, dest, rel_key, ref_map):
        """导出材质资源"""
        dest.mkdir(parents=True, exist_ok=True)
        path = dest / f"{tree['m_Name']}.mat"
        path.write_text(self.object_yaml(obj, tree, ref_map), encoding="utf-8")
        self.write_meta(path, "NativeFormatImporter", rel_key)
        return path

    def group_by_container(self, objects):
        """按容器分组对象"""
        grouped = {}
        for obj, tree in objects:
            grouped.setdefault(obj.container or "", []).append((obj, tree))
        return grouped

    def collect_ui_groups(self, bundle_all):
        """按主题分组节庆对象"""
        groups = {}
        for obj, tree in bundle_all:
            container = obj.container or ""
            if not container.lower().startswith(self.THEME_PREFIX):
                continue
            parts = container.split("/")
            theme = parts[5] if len(parts) > 5 else "unknown"
            groups.setdefault(theme, []).append((obj, tree))
        return groups

    def export_theme_textures(self, info, items, folder, rel_dir):
        """导出主题贴图"""
        for obj, tree in items:
            if obj.type.name != "Texture2D":
                continue
            rel = f"{rel_dir}/{tree['m_Name']}.png"
            if self.export_texture(obj, tree, folder, rel):
                info["textures"][tree["m_Name"]] = rel

    def export_theme_materials(self, info, items, folder, rel_dir, ref_map):
        """导出主题材质"""
        for obj, tree in items:
            rel = f"{rel_dir}/{tree['m_Name']}.mat"
            self.export_material(obj, tree, folder, rel, ref_map)
            info["materials"][tree["m_Name"]] = self.material_info(
                tree, ref_map, obj.assets_file.name, obj.path_id
            )

    def export_theme_prefab(self, info, theme, items, bundle_all, ref_map, root, stem):
        """导出主题 prefab"""
        root_obj = items[0][0]
        group = self.subtree(bundle_all, root_obj.assets_file.name, root_obj.path_id)
        self.write_prefab(group, root, ref_map, stem)
        kind = "click" if "p_main" in stem.lower() else "trail"
        info[kind] = self.parse_prefab(group, ref_map, root_obj.assets_file.name, theme, kind)

    def export_theme_item(self, info, theme, rel_base, root, container, items, bundle_all, ref_map):
        """按容器类型分发导出"""
        p = Path(container)
        folder = root / p.parent.name
        rel_dir = f"{rel_base}/{p.parent.name}"
        suffix = p.suffix.lower()
        if suffix == ".png":
            self.export_theme_textures(info, items, folder, rel_dir)
        elif suffix == ".mat":
            self.export_theme_materials(info, items, folder, rel_dir, ref_map)
        elif suffix == ".prefab":
            self.export_theme_prefab(info, theme, items, bundle_all, ref_map, root, p.stem)

    def extract_theme(self, theme, objects, bundle_all, ref_map):
        """提取单个节庆主题"""
        rel_base = f"Assets/AssetBundles/UI/CommonEx/TouchEffect/{theme}"
        root = self.out_dir / rel_base
        info = self.new_info(self.UI_BUNDLE_REL, rel_base)
        for container, items in sorted(self.group_by_container(objects).items()):
            self.export_theme_item(info, theme, rel_base, root, container, items, bundle_all, ref_map)
        return info

    def extract_themes(self):
        """提取全部节庆主题"""
        bundle_env = UnityPy.load(str(self.ui_bundle))
        bundle_all = self.collect(bundle_env)
        bundle_ref = self.build_ref_map(bundle_all)
        for theme, objects in sorted(self.collect_ui_groups(bundle_all).items()):
            self.themes[theme] = self.extract_theme(theme, objects, bundle_all, bundle_ref)

    def load_default(self):
        """加载默认主题对象"""
        data_env = UnityPy.load(str(self.data_bundle))
        entries = self.collect(data_env, files=self.DEFAULT_FILES)
        return entries, self.build_ref_map(entries)

    def export_default_assets(self, info, entries, ref_map, root, rel_base):
        """导出默认主题资源"""
        for obj, tree in entries:
            name = tree.get("m_Name") or ""
            if obj.type.name == "Texture2D" and name.startswith(("fx_", "cursur")):
                rel = f"{rel_base}/texture/{name}.png"
                if self.export_texture(obj, tree, root / "texture", rel):
                    info["textures"][name] = rel
            elif obj.type.name == "Material" and name.startswith("Fx_Touch"):
                rel = f"{rel_base}/materials/{name}.mat"
                self.export_material(obj, tree, root / "materials", rel, ref_map)
                info["materials"][name] = self.material_info(
                    tree, ref_map, obj.assets_file.name, obj.path_id
                )

    def write_default_prefabs(self, info, entries, ref_map, root):
        """写入默认主题 prefab"""
        for file_name, root_id, stem, kind in self.DEFAULT_PREFABS:
            group = self.subtree(entries, file_name, root_id)
            self.write_prefab(group, root, ref_map, stem)
            if kind in ("click", "trail"):
                info[kind] = self.parse_prefab(group, ref_map, file_name, "default", kind)

    def write_default(self, entries, ref_map):
        """写入默认主题数据"""
        rel_base = "Assets/Resources/Template/UI/TouchEffect"
        root = self.out_dir / rel_base
        info = self.new_info(self.DATA_BUNDLE_REL, rel_base)
        info["ui"] = None
        self.export_default_assets(info, entries, ref_map, root, rel_base)
        self.write_default_prefabs(info, entries, ref_map, root)
        self.themes["default"] = info

    def find_shader(self, entries):
        """查找目标 shader 对象"""
        for obj, tree in entries:
            if obj.type.name != "Shader":
                continue
            parsed = obj.read().m_ParsedForm
            if parsed and parsed.m_Name == self.SHADER_NAME:
                return obj, tree
        return None, None

    def shader_payload(self, tree):
        """构建 shader 参数数据"""
        pf = tree.get("m_ParsedForm", {})
        subs = pf.get("m_SubShaders", [])
        tags = subs[0].get("m_Tags", {}).get("tags", {}) if subs else {}
        return {
            "name": pf.get("m_Name"),
            "customEditor": pf.get("m_CustomEditorName"),
            "properties": pf.get("m_PropInfo", {}).get("m_Props", []),
            "keywords": pf.get("m_KeywordNames", []),
            "subShaders": len(subs),
            "tags": tags,
        }

    def extract_shader(self, entries, ref_map):
        """导出 shader 资产与参数"""
        shader_dir = self.out_dir / "Assets/Shader"
        shader_dir.mkdir(parents=True, exist_ok=True)
        obj, tree = self.find_shader(entries)
        if obj is None:
            return None
        path = shader_dir / self.SHADER_ASSET
        path.write_text(self.yaml_header() + self.object_yaml(obj, tree, ref_map), encoding="utf-8")
        self.write_meta(path, "NativeFormatImporter", self.SHADER_KEY)
        shader_json = self.shader_payload(tree)
        self.write_json(self.data_dir / "shader.json", shader_json)
        return shader_json

    def new_info(self, source, rel_base):
        """创建主题数据骨架"""
        return {
            "source": source,
            "path": rel_base,
            "textures": {},
            "materials": {},
            "click": None,
            "trail": None,
        }

    def write_json(self, path, data):
        """写入格式化 json"""
        path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")

    def write_payload(self, shader_json):
        """写入汇总数据文件"""
        payload = {
            "source": {
                "bundle": self.UI_BUNDLE_REL,
                "baseBundle": self.DATA_BUNDLE_REL,
                "unityVersion": self.UNITY_VERSION,
            },
            "touchEffect": dict(self.TOUCH_EFFECT),
            "shader": shader_json,
            "themes": self.themes,
        }
        self.write_json(self.data_dir / "effect.json", payload)

    def check_bundles(self):
        """检查 bundle 是否存在"""
        for path, rel in ((self.ui_bundle, self.UI_BUNDLE_REL), (self.data_bundle, self.DATA_BUNDLE_REL)):
            if not path.is_file():
                raise FileNotFoundError(f"missing {rel}")

    def print_summary(self):
        """输出提取统计"""
        print(f"extract themes: {len(self.themes)}")
        for name, info in self.themes.items():
            click = len(info["click"]["systems"]) if info["click"] else 0
            trail = len(info["trail"]["systems"]) if info["trail"] else 0
            mats, tex = len(info["materials"]), len(info["textures"])
            print(f"theme {name}: click {click} trail {trail} mats {mats} tex {tex}")

    def run(self):
        """执行完整提取流程"""
        self.out_dir.mkdir(parents=True, exist_ok=True)
        self.data_dir.mkdir(parents=True, exist_ok=True)
        self.check_bundles()
        self.extract_themes()
        entries, ref_map = self.load_default()
        self.write_default(entries, ref_map)
        shader_json = self.extract_shader(entries, ref_map)
        self.write_payload(shader_json)
        self.print_summary()
        return self.themes


if __name__ == "__main__":
    Extractor().run()
