$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing

$csharpCode = @"
using System;
using System.Drawing;
using System.Drawing.Drawing2D;

public static class VisualFeatureExtractor {
    public static double[] Extract63(string filePath) {
        using (var src = new Bitmap(filePath))
        using (var bmp = new Bitmap(32, 32)) {
            using (var g = Graphics.FromImage(bmp)) {
                g.InterpolationMode = InterpolationMode.Bilinear;
                g.DrawImage(src, 0, 0, 32, 32);
            }

            double[] vec = new double[63];
            int[,] rArr = new int[32, 32];
            int[,] gArr = new int[32, 32];
            int[,] bArr = new int[32, 32];

            int greenCount = 0;
            int warmBrownCount = 0;

            for (int y = 0; y < 32; y++) {
                for (int x = 0; x < 32; x++) {
                    Color c = bmp.GetPixel(x, y);
                    int r = c.R, gr = c.G, b = c.B;
                    rArr[y, x] = r;
                    gArr[y, x] = gr;
                    bArr[y, x] = b;

                    if (gr > r * 1.04 && gr > b * 1.06 && gr > 35) greenCount++;
                    else if (r >= gr && gr >= b && r > 65 && (r - b) > 15) warmBrownCount++;
                }
            }

            int idx = 0;
            for (int by = 0; by < 4; by++) {
                for (int bx = 0; bx < 4; bx++) {
                    double sr = 0, sg = 0, sb = 0;
                    for (int dy = 0; dy < 8; dy++) {
                        for (int dx = 0; dx < 8; dx++) {
                            int py = by * 8 + dy;
                            int px = bx * 8 + dx;
                            sr += rArr[py, px];
                            sg += gArr[py, px];
                            sb += bArr[py, px];
                        }
                    }
                    vec[idx++] = Math.Round(sr / (64.0 * 255.0), 3);
                    vec[idx++] = Math.Round(sg / (64.0 * 255.0), 3);
                    vec[idx++] = Math.Round(sb / (64.0 * 255.0), 3);
                }
            }

            double cr = 0, cg = 0, cb = 0;
            int darkSeedCount = 0;
            int creamIvoryCount = 0;
            double satSum = 0, valSum = 0;
            int[] hueBins = new int[6];

            for (int y = 8; y < 24; y++) {
                for (int x = 8; x < 24; x++) {
                    int r = rArr[y, x], gr = gArr[y, x], b = bArr[y, x];
                    cr += r; cg += gr; cb += b;
                    if ((r + gr + b) < 195) darkSeedCount++;
                    if (r > 170 && gr > 145 && b > 95 && Math.Abs(r - gr) < 45) creamIvoryCount++;

                    double rf = r / 255.0, gf = gr / 255.0, bf = b / 255.0;
                    double max = Math.Max(rf, Math.Max(gf, bf));
                    double min = Math.Min(rf, Math.Min(gf, bf));
                    double delta = max - min;
                    double sat = (max <= 0.0001) ? 0.0 : (delta / max);
                    satSum += sat;
                    valSum += max;

                    if (sat > 0.15 && delta > 0.0001) {
                        double hue = 0;
                        if (max == rf) hue = 60.0 * (((gf - bf) / delta) % 6.0);
                        else if (max == gf) hue = 60.0 * (((bf - rf) / delta) + 2.0);
                        else hue = 60.0 * (((rf - gf) / delta) + 4.0);
                        if (hue < 0) hue += 360.0;
                        int bin = (int)Math.Floor(hue / 60.0);
                        if (bin < 0) bin = 0;
                        if (bin > 5) bin = 5;
                        hueBins[bin]++;
                    }
                }
            }

            vec[48] = Math.Round(cr / (256.0 * 255.0), 3);
            vec[49] = Math.Round(cg / (256.0 * 255.0), 3);
            vec[50] = Math.Round(cb / (256.0 * 255.0), 3);
            vec[51] = Math.Round(greenCount / 1024.0, 3);
            vec[52] = Math.Round(warmBrownCount / 1024.0, 3);
            vec[53] = Math.Round(darkSeedCount / 256.0, 3);
            vec[54] = Math.Round(creamIvoryCount / 256.0, 3);
            vec[55] = Math.Round(satSum / 256.0, 3);
            vec[56] = Math.Round(valSum / 256.0, 3);
            for (int hb = 0; hb < 6; hb++) {
                vec[57 + hb] = Math.Round(hueBins[hb] / 256.0, 3);
            }
            return vec;
        }
    }
}
"@

Add-Type -TypeDefinition $csharpCode -ReferencedAssemblies System.Drawing

$baseDir = Split-Path -Parent $PSScriptRoot
$plantRoot = Join-Path $baseDir "dataset\indian_medicinal_plants\Medicinal plant dataset"
$nutRoot = Join-Path $baseDir "dataset\tree_nuts\train"
$outPath = Join-Path $baseDir "data\visual_index.json"

$samples = New-Object System.Collections.ArrayList

# 1. Sample 8 evenly spaced images per plant class (40 classes * 8 = 320 prototypes)
Get-ChildItem -Directory $plantRoot | ForEach-Object {
    $key = $_.Name.ToLowerInvariant()
    $files = Get-ChildItem -File $_.FullName | Where-Object { $_.Extension -match '\.(jpg|jpeg|png)$' } | Sort-Object Name
    if ($files.Count -gt 0) {
        $step = [Math]::Max(1, [Math]::Floor($files.Count / 8))
        $picked = 0
        for ($i = 0; $i -lt $files.Count -and $picked -lt 8; $i += $step) {
            try {
                $v = [VisualFeatureExtractor]::Extract63($files[$i].FullName)
                $null = $samples.Add(@{ kind = "plant"; key = $key; vec = $v })
                $picked++
            } catch {}
        }
    }
}

# 2. Sample 10 evenly spaced images per nut class (10 classes * 10 = 100 prototypes)
Get-ChildItem -Directory $nutRoot | ForEach-Object {
    $key = $_.Name.ToLowerInvariant()
    $files = Get-ChildItem -File $_.FullName | Where-Object { $_.Extension -match '\.(jpg|jpeg|png)$' } | Sort-Object Name
    if ($files.Count -gt 0) {
        $step = [Math]::Max(1, [Math]::Floor($files.Count / 10))
        $picked = 0
        for ($i = 0; $i -lt $files.Count -and $picked -lt 10; $i += $step) {
            try {
                $v = [VisualFeatureExtractor]::Extract63($files[$i].FullName)
                $null = $samples.Add(@{ kind = "nut"; key = $key; vec = $v })
                $picked++
            } catch {}
        }
    }
}

# 3. Include assets/images/tulsi_real.jpg and neem_real.jpg
$extraFiles = @(
    @{ kind = "plant"; key = "tulasi"; path = (Join-Path $baseDir "assets\images\tulsi_real.jpg") },
    @{ kind = "plant"; key = "neem"; path = (Join-Path $baseDir "assets\images\neem_real.jpg") }
)
foreach ($ef in $extraFiles) {
    if (Test-Path $ef.path) {
        try {
            $v = [VisualFeatureExtractor]::Extract63($ef.path)
            $null = $samples.Add(@{ kind = $ef.kind; key = $ef.key; vec = $v })
        } catch {}
    }
}

$payload = @{
    version = 1
    dims = 63
    totalPrototypes = $samples.Count
    samples = $samples
}

$json = $payload | ConvertTo-Json -Depth 4 -Compress
[System.IO.File]::WriteAllText($outPath, $json, [System.Text.UTF8Encoding]::new($false))
Write-Host "Built visual index at $outPath with $($samples.Count) prototypes ($([Math]::Round((Get-Item $outPath).Length / 1024.0, 1)) KB)"
