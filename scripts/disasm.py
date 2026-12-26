#!/usr/bin/env python3
import subprocess
from pathlib import Path
import lz4.block
import UnityPy

ROOT = Path(__file__).resolve().parents[1]
SHADER_DIR = ROOT / "output/unity/Assets/Shader"
CACHE = ROOT / "output/cache"
TOOL = ROOT / "tools/disassembler"
PROJECT = TOOL / "disassembler.csproj"
DLL = TOOL / "bin/Release/net10.0/disassembler.dll"


def ensure_tool():
    """构建反汇编工具"""
    sources = [PROJECT, TOOL / "Program.cs"]
    if DLL.exists() and all(DLL.stat().st_mtime >= p.stat().st_mtime for p in sources):
        return
    subprocess.run(["dotnet", "build", str(PROJECT), "-c", "Release"], check=True)


def main():
    """主入口"""
    CACHE.mkdir(parents=True, exist_ok=True)
    SHADER_DIR.mkdir(parents=True, exist_ok=True)
    ensure_tool()
    env = UnityPy.load(str(ROOT / "output/bundles/data.unity3d"))
    found = None
    for obj in env.objects:
        if obj.type.name != "Shader" or obj.assets_file.name != "sharedassets0.assets":
            continue
        d = obj.read()
        if d.m_ParsedForm and d.m_ParsedForm.m_Name == "Game/Particles/Common/General":
            found = d
            break
    if found is None:
        raise SystemExit("shader not found in data.unity3d")
    blob = lz4.block.decompress(bytes(found.compressedBlob), uncompressed_size=found.decompressedLengths[0][0])
    raw = CACHE / "shader_decompressed.bin"
    raw.write_bytes(blob)
    (SHADER_DIR / "Game_Particles_Common_General.shaderblob.bin").write_bytes(blob)
    asm = SHADER_DIR / "Game_Particles_Common_General.dxbc.asm"
    subprocess.run(["dotnet", str(DLL), str(raw), str(asm)], check=True)
    print(f"shader blob {len(blob)} bytes and dxbc disassembly written")


if __name__ == "__main__":
    main()
