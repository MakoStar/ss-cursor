using System;
using System.IO;
using System.Text;
using SharpDX.D3DCompiler;

class Program
{
    static void Main(string[] args)
    {
        byte[] data = File.ReadAllBytes(args[0]);
        byte[] magic = Encoding.ASCII.GetBytes("DXBC");
        int idx = 0;
        int count = 0;
        var sb = new StringBuilder();
        while ((idx = IndexOf(data, magic, idx)) >= 0)
        {
            int total = BitConverter.ToInt32(data, idx + 24);
            int nchunks = BitConverter.ToInt32(data, idx + 28);
            bool isPs = false;
            for (int c = 0; c < nchunks; c++)
            {
                int off = BitConverter.ToInt32(data, idx + 32 + c * 4);
                string tag = Encoding.ASCII.GetString(data, idx + off, 4);
                if (tag == "SHDR")
                {
                    uint ver = BitConverter.ToUInt32(data, idx + off + 8);
                    isPs = (ver & 0xFFFF) == 0x0040;
                }
            }
            if (isPs)
            {
                byte[] blob = new byte[total];
                Array.Copy(data, idx, blob, 0, total);
                using (var bc = new ShaderBytecode(blob))
                {
                    sb.AppendLine($"===== PS VARIANT {count} at {idx} =====");
                    sb.AppendLine(bc.Disassemble(DisassemblyFlags.EnableInstructionNumbering));
                }
                count++;
            }
            idx += 4;
        }
        File.WriteAllText(args[1], sb.ToString(), Encoding.UTF8);
        Console.WriteLine($"disassembled {count} pixel shaders");
    }

    static int IndexOf(byte[] data, byte[] needle, int start)
    {
        for (int i = start; i <= data.Length - needle.Length; i++)
        {
            bool ok = true;
            for (int j = 0; j < needle.Length; j++)
                if (data[i + j] != needle[j]) { ok = false; break; }
            if (ok) return i;
        }
        return -1;
    }
}
