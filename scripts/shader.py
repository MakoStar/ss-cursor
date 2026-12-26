#!/usr/bin/env python3
import json
from pathlib import Path


class ShaderConfig:
    """着色器配置常量"""

    # 项目根目录
    ROOT = Path(__file__).resolve().parents[1]
    # 提取数据目录
    DATA_REL = "assets"
    # 着色器参数文件名
    SHADER_JSON = "shader.json"
    # 导出 shader 相对路径
    OUT_REL = "output/unity/Assets/Shader/Game_Particles_Common_General.shader"
    # 着色器属性头部
    SHADER_HEAD = """Shader "Game/Particles/Common/General"
{
    Properties
    {
"""
    # 着色器本体模板
    SHADER_BODY = """    }
    SubShader
    {
        Tags { "DisableBatching"="False" "IGNOREPROJECTOR"="true" "PreviewType"="Plane" "Queue"="Transparent" "RenderPipeline"="UniversalPipeline" "RenderType"="Transparent" }
        LOD 100
        Pass
        {
            Name "FORWARD"
            Tags { "LightMode"="UniversalForward" }
            Blend [_SrcBlend] [_DstBlend]
            Cull [_Cull]
            ZWrite [_ZWrite]
            ZTest [_ZTest]
            Stencil { Ref [_Stencil] Comp [_StencilComp] Pass [_StencilPassOp] Fail [_StencilFailOp] }
            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma multi_compile_local _ _USEPARTICLEVALUE_ON
            #pragma multi_compile_local _ _USETWOCOLOR_ON
            #pragma multi_compile_local _ _ALPHAPREMULTIPLY_ON
            #pragma multi_compile_local _ _ALPHATEST_ON
            #pragma multi_compile_local _ _USEMASK_ON
            #pragma multi_compile_local _ _USEDISSOLUTION_ON
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            sampler2D _MainTex;
            float4 _MainTex_ST;
            sampler2D _MaskTexture;
            float4 _TintColor;
            float4 _WhiteColor;
            float4 _BlackColor;
            float _ColorBloom;
            float _WhiteColorBloom;
            float _BlackColorBloom;
            float _ColorOffset;
            float _GradientSmooth;
            float _Cutoff;
            float _MaskSmooth;
            float2 _MaskOffset;
            float2 _MaskAutoPannerSpeed;
            float2 _BaseAutoPannerSpeed;
            float _Time;
            struct Attributes
            {
                float4 vertex : POSITION;
                float2 uv : TEXCOORD0;
                float4 color : COLOR;
            };
            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                float2 uv : TEXCOORD0;
                float4 color : COLOR;
            };
            Varyings vert(Attributes IN)
            {
                Varyings OUT;
                OUT.positionCS = TransformObjectToHClip(IN.vertex.xyz);
                OUT.uv = TRANSFORM_TEX(IN.uv, _MainTex) + _BaseAutoPannerSpeed * _Time.y;
                OUT.color = IN.color;
                return OUT;
            }
            half4 frag(Varyings IN) : SV_Target
            {
                half4 tex = tex2D(_MainTex, IN.uv);
                half4 v = IN.color;
                half4 o = tex;
                #if _USEPARTICLEVALUE_ON
                o.a *= v.a;
                #endif
                #if _USETWOCOLOR_ON
                half lum = max(tex.r, max(tex.g, tex.b));
                half g = saturate((lum + _ColorOffset - (0.5 - _GradientSmooth * 0.5)) / _GradientSmooth);
                g = g * g * (3.0 - 2.0 * g);
                half3 blackBase = _BlackColor.rgb * _BlackColorBloom * _ColorBloom;
                half3 whiteBase = _WhiteColor.rgb * _WhiteColorBloom * _ColorBloom;
                half3 grad = lerp(blackBase, whiteBase, g);
                half3 vc = _UseVColorCtrSingleColor > 0.5 ? v.rgb : half3(1, 1, 1);
                half3 inv = _VColorCtrBColorOrWColor > 0.5 ? half3(1, 1, 1) : v.rgb;
                o.rgb = grad * inv;
                #else
                o.rgb *= _ColorBloom;
                #if _USEPARTICLEVALUE_ON
                o.rgb *= v.rgb;
                #endif
                #endif
                o *= _TintColor;
                #if _USE_GAMMA_SPACE
                o.rgb = o.rgb <= 0.0031308 ? o.rgb * 12.92 : pow(abs(o.rgb), 1.0 / 2.4) * 1.055 - 0.055;
                #endif
                #if _ALPHATEST_ON
                clip(o.a - _Cutoff);
                #endif
                #if _ALPHAPREMULTIPLY_ON
                o.rgb *= o.a;
                #endif
                return saturate(o);
            }
            ENDHLSL
        }
    }
}
"""


class ShaderBuilder(ShaderConfig):
    def __init__(self, root=None):
        """初始化输入输出路径"""
        self.root = Path(root) if root else self.ROOT
        self.data_dir = self.root / self.DATA_REL
        self.out_path = self.root / self.OUT_REL

    def def_value(self, prop, index):
        """读取属性默认值分量"""
        return prop.get(f"m_DefValue[{index}]", 0)

    def prop_line(self, prop):
        """生成属性行"""
        name = prop["m_Name"]
        desc = prop.get("m_Description", "")
        ptype = prop["m_Type"]
        attrs = prop.get("m_Attributes", [])
        values = [self.def_value(prop, i) for i in range(4)]
        default = str(values[0])
        if ptype == 0:
            body, default = "Color", "({:.6f}, {:.6f}, {:.6f}, {:.6f})".format(*values)
        elif ptype == 4:
            body, default = "2D", '"white" {}'
        elif ptype == 1:
            body, default = "Vector", "({:.6f}, {:.6f}, {:.6f}, {:.6f})".format(*values)
        elif ptype == 3 and "IntRange" not in attrs:
            body, default = f"Range({values[1]:g}, {values[2]:g})", str(values[0])
        else:
            body = "Float"
        parts = [p for p in [" ".join(f"[{a}]" for a in attrs), name, f'"{desc}"', body] if p]
        return "        " + " ".join(parts) + " = " + str(default)

    def render(self, shader):
        """拼接着色器文本"""
        props = "".join(self.prop_line(prop) + "\n" for prop in shader["properties"])
        return self.SHADER_HEAD + props + self.SHADER_BODY

    def run(self):
        """写入着色器文件"""
        shader = json.loads((self.data_dir / self.SHADER_JSON).read_text(encoding="utf-8"))
        self.out_path.write_text(self.render(shader), encoding="utf-8")
        print(f"shader written: {self.out_path.name} properties {len(shader['properties'])}")
        return self.out_path


def main():
    """入口"""
    ShaderBuilder().run()


if __name__ == "__main__":
    main()
