#!/usr/bin/env python3
import re


class Prefabs:
    def rnd(self, x, n=4):
        """数值精简取整"""
        if not isinstance(x, float):
            return x
        v = round(x, n)
        return int(v) if v == int(v) else v

    def slim_curve(self, data):
        """精简曲线数据"""
        if not isinstance(data, dict):
            return None
        state = int(data.get("minMaxState") or 0)
        out = {"s": state}
        if state in (0, 1, 2) and "scalar" in data:
            out["v"] = self.rnd(data["scalar"])
        if state in (1, 2, 3, 4):
            if "minScalar" in data:
                out["min"] = self.rnd(data["minScalar"])
            if state != 1 and "scalar" in data:
                out["max"] = self.rnd(data["scalar"])
        for src, key in (("maxCurve", "keys"), ("minCurve", "keysMin")):
            curve = data.get(src)
            keys = curve.get("m_Curve") if isinstance(curve, dict) else None
            if isinstance(keys, list) and keys:
                out[key] = [
                    [self.rnd(k.get("time")), self.rnd(k.get("value")), self.rnd(k.get("inSlope")), self.rnd(k.get("outSlope"))]
                    for k in keys
                ]
        if len(out) == 1 and state == 0:
            out["v"] = 0
        return out

    def rgba(self, value):
        """规范化颜色分量"""
        if not isinstance(value, dict):
            return None
        return {k: self.rnd(value.get(k, 1)) for k in ("r", "g", "b", "a")}

    def slim_keys(self, grad, count, time_key, fields):
        """精简渐变关键帧"""
        keys = []
        for i in range(count):
            key = grad.get(f"key{i}")
            if not isinstance(key, dict):
                continue
            item = {"t": self.rnd((grad.get(f"{time_key}{i}") or 0) / 65535, 5)}
            item.update({f: self.rnd(key.get(f)) for f in fields})
            keys.append(item)
        keys.sort(key=lambda item: item["t"])
        return keys

    def slim_gradient(self, data):
        """精简渐变数据"""
        if not isinstance(data, dict):
            return None
        state = int(data.get("minMaxState") or 0)
        out = {"s": state}
        if state in (0, 2, 4):
            for src, key in (("minColor", "min"), ("maxColor", "max")):
                color = self.rgba(data.get(src))
                if color:
                    out[key] = color
        grad = data.get("maxGradient")
        if isinstance(grad, dict):
            colors = self.slim_keys(grad, int(grad.get("m_NumColorKeys") or 0), "ctime", ("r", "g", "b"))
            alphas = self.slim_keys(grad, int(grad.get("m_NumAlphaKeys") or 0), "atime", ("a",))
            if colors:
                out["colors"] = colors
            if alphas:
                out["alphas"] = alphas
        return out if len(out) > 1 else None

    def has_curve(self, curve):
        """判断曲线是否有有效数值"""
        return bool(curve and any(curve.get(k) for k in ("v", "min", "max", "keys")))

    def slim_burst(self, burst):
        """精简单个爆发项"""
        count = burst.get("count") or self.slim_curve(burst.get("countCurve")) or {}
        n = count.get("v") if isinstance(count, dict) else count
        if isinstance(count, dict) and count.get("min") is not None:
            n = count.get("min")
        return {"time": self.rnd(burst.get("time") or 0), "count": int(n or 0)}

    def slim_module_emission(self, data):
        """精简发射模块"""
        if not isinstance(data, dict) or not data.get("enabled"):
            return None
        out = {}
        rate = self.slim_curve(data.get("rateOverTime"))
        dist = self.slim_curve(data.get("rateOverDistance"))
        if self.has_curve(rate):
            out["rate"] = rate
        if self.has_curve(dist):
            out["distance"] = dist
        bursts = [self.slim_burst(b) for b in data.get("m_Bursts") or data.get("bursts") or [] if isinstance(b, dict)]
        if bursts:
            out["bursts"] = bursts
        return out or None

    def slim_module_trail(self, data):
        """精简拖尾模块"""
        if not isinstance(data, dict) or not data.get("enabled"):
            return None
        return {
            "mode": int(data.get("mode") or 0),
            "lifetime": self.slim_curve(data.get("lifetime")),
            "minVertexDistance": self.rnd(data.get("minVertexDistance") or 0.001, 6),
            "ribbonCount": int(data.get("ribbonCount") or 1),
            "dieWithParticles": bool(data.get("dieWithParticles")),
            "sizeAffectsWidth": bool(data.get("sizeAffectsWidth")),
            "widthOverTrail": self.slim_curve(data.get("widthOverTrail")),
            "colorOverTrail": self.slim_gradient(data.get("colorOverTrail")),
            "colorOverLifetime": self.slim_gradient(data.get("colorOverLifetime")),
            "inheritParticleColor": bool(data.get("inheritParticleColor")),
            "ratio": self.rnd(data.get("ratio")),
        }

    def slim_module_uv(self, data):
        """精简序列帧模块"""
        if not isinstance(data, dict) or not data.get("enabled"):
            return None
        return {
            "tilesX": int(data.get("tilesX") or 1),
            "tilesY": int(data.get("tilesY") or 1),
            "animation": int(data.get("animation") or 0),
            "fps": self.rnd(data.get("fps") or 0),
            "frameOverTime": self.slim_curve(data.get("frameOverTime")),
            "startFrame": self.slim_curve(data.get("startFrame")),
            "rowMode": int(data.get("rowMode") or 0),
            "rowIndex": int(data.get("rowIndex") or 0),
            "randomRow": bool(data.get("randomRow")),
            "cycles": self.rnd(data.get("cycles") or 1),
        }

    def slim_module_shape(self, data):
        """精简形状模块"""
        if not isinstance(data, dict) or not data.get("enabled"):
            return None
        radius = data.get("radius") or {}
        arc = data.get("arc")
        return {
            "type": int(data.get("type") or 0),
            "radius": self.rnd(radius.get("value") if isinstance(radius, dict) else radius),
            "radiusThickness": self.rnd(data.get("radiusThickness")),
            "arc": self.rnd(arc.get("value") if isinstance(arc, dict) else arc),
            "angle": self.rnd(data.get("angle")),
            "length": self.rnd(data.get("length")),
            "randomDirection": self.rnd(data.get("randomDirectionAmount")),
            "sphericalDirection": self.rnd(data.get("sphericalDirectionAmount")),
        }

    def slim_module_clamp(self, data):
        """精简限速模块"""
        if not isinstance(data, dict) or not data.get("enabled"):
            return None
        drag = self.slim_curve(data.get("drag"))
        return {
            "dampen": self.rnd(data.get("dampen") or 0),
            "magnitude": self.slim_curve(data.get("magnitude")),
            "drag": self.rnd(drag.get("v") if drag else 0),
            "dragBySize": bool(data.get("multiplyDragByParticleSize")),
            "dragByVelocity": bool(data.get("multiplyDragByParticleVelocity")),
        }

    def slim_module_velocity(self, data):
        """精简速度模块"""
        if not isinstance(data, dict) or not data.get("enabled"):
            return None
        return {
            "x": self.slim_curve(data.get("x")),
            "y": self.slim_curve(data.get("y")),
            "radial": self.slim_curve(data.get("radial")),
            "speedModifier": self.slim_curve(data.get("speedModifier")),
        }

    def slim_particle_system(self, ps, name, texture, render_mode, blend, bloom):
        """精简粒子系统数据"""
        initial = ps.get("InitialModule") or {}
        entry = {
            "name": name,
            "texture": texture,
            "blend": blend,
            "renderMode": render_mode,
        }
        if bloom is not None and bloom != 1:
            entry["bloom"] = self.rnd(bloom, 3)
        delay = ps.get("startDelay")
        if isinstance(delay, dict):
            entry["delay"] = self.rnd(delay.get("scalar") or delay.get("minScalar") or 0)
        if ps.get("lengthInSec"):
            entry["duration"] = self.rnd(ps["lengthInSec"])
        if ps.get("speed") not in (None, 1):
            entry["simulationSpeed"] = self.rnd(ps["speed"])
        entry["initial"] = {
            "lifetime": self.slim_curve(initial.get("startLifetime")),
            "speed": self.slim_curve(initial.get("startSpeed")),
            "size": self.slim_curve(initial.get("startSize")),
            "rotation": self.slim_curve(initial.get("startRotation")),
            "color": self.slim_gradient(initial.get("startColor")),
            "gravity": self.slim_curve(initial.get("gravityModifier")),
            "maxParticles": int(initial.get("maxNumParticles") or 0),
        }
        emission = self.slim_module_emission(ps.get("EmissionModule"))
        if emission:
            entry["emission"] = emission
        for source, key, field, parser in (
            ("SizeModule", "size", "curve", self.slim_curve),
            ("ColorModule", "color", "gradient", self.slim_gradient),
            ("RotationModule", "rotation", "curve", self.slim_curve),
        ):
            module = ps.get(source) or {}
            if module.get("enabled"):
                entry[key] = parser(module.get(field))
        for source, key, parser in (
            ("VelocityModule", "velocity", self.slim_module_velocity),
            ("ClampVelocityModule", "clampVelocity", self.slim_module_clamp),
            ("ShapeModule", "shape", self.slim_module_shape),
            ("UVModule", "uv", self.slim_module_uv),
            ("TrailModule", "trail", self.slim_module_trail),
        ):
            value = parser(ps.get(source))
            if value:
                entry[key] = value
        return entry

    def ts_key(self, key):
        """格式化对象键名"""
        return key if re.match(r"^[A-Za-z_$][\w$]*$", key) else f"'{key}'"

    def ts_value(self, value, indent=0):
        """转换为 TS 字面量"""
        pad = "  " * indent
        inner = "  " * (indent + 1)
        if isinstance(value, dict):
            if not value:
                return "{}"
            items = [f"{inner}{self.ts_key(k)}: {self.ts_value(v, indent + 1)}" for k, v in value.items()]
            return "{\n" + ",\n".join(items) + f"\n{pad}}}"
        if isinstance(value, list):
            if not value:
                return "[]"
            if all(not isinstance(v, (dict, list)) for v in value):
                return "[" + ", ".join(self.ts_value(v) for v in value) + "]"
            items = [f"{inner}{self.ts_value(v, indent + 1)}" for v in value]
            return "[\n" + ",\n".join(items) + f"\n{pad}]"
        if isinstance(value, bool):
            return "true" if value else "false"
        if value is None:
            return "undefined"
        if isinstance(value, str):
            return "'" + value.replace("\\", "\\\\").replace("'", "\\'") + "'"
        return str(value)
