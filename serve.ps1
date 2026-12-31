# Server tĩnh cục bộ đa luồng bằng PowerShell (.NET ThreadPool - stream MP3 không bao giờ chặn tải ảnh)
param(
    [int]$Port = 8080
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

$listener = $null
$prefix = $null
for ($p = $Port; $p -lt ($Port + 10); $p++) {
    $tryListener = New-Object System.Net.HttpListener
    $tryPrefix = "http://localhost:$p/"
    $tryListener.Prefixes.Add($tryPrefix)
    try {
        $tryListener.Start()
        $listener = $tryListener
        $prefix = $tryPrefix
        break
    } catch {
        $tryListener.Close()
    }
}

if (-not $listener) {
    throw "Khong mo duoc cong tu $Port den $($Port + 9)."
}

# Biên dịch C# handler nhỏ gọn chạy trực tiếp trên .NET ThreadPool để xử lý song song hàng chục request (MP3 + ảnh) không nghẽn
$csCode = @"
using System;
using System.Collections.Generic;
using System.IO;
using System.Net;
using System.Threading;

public static class StaticHttpWorker {
    private static readonly Dictionary<string, string> Mime = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase) {
        { ".html",  "text/html; charset=utf-8" },
        { ".css",   "text/css; charset=utf-8" },
        { ".js",    "application/javascript; charset=utf-8" },
        { ".json",  "application/json; charset=utf-8" },
        { ".png",   "image/png" },
        { ".jpg",   "image/jpeg" },
        { ".jpeg",  "image/jpeg" },
        { ".webp",  "image/webp" },
        { ".gif",   "image/gif" },
        { ".avif",  "image/avif" },
        { ".svg",   "image/svg+xml" },
        { ".ico",   "image/x-icon" },
        { ".mp3",   "audio/mpeg" },
        { ".m4a",   "audio/mp4" },
        { ".ogg",   "audio/ogg" },
        { ".wav",   "audio/wav" },
        { ".woff2", "font/woff2" }
    };

    public static void Dispatch(HttpListenerContext ctx, string root) {
        ThreadPool.QueueUserWorkItem(_ => Handle(ctx, root));
    }

    private static void Handle(HttpListenerContext ctx, string root) {
        try {
            string method = (ctx.Request.HttpMethod ?? "GET").ToUpperInvariant();
            string reqPath = Uri.UnescapeDataString(ctx.Request.Url.AbsolutePath.TrimStart('/'));
            if (string.IsNullOrWhiteSpace(reqPath)) reqPath = "index.html";

            string fullRoot = Path.GetFullPath(root);
            string fullPath = Path.GetFullPath(Path.Combine(fullRoot, reqPath));
            if (!fullPath.StartsWith(fullRoot, StringComparison.OrdinalIgnoreCase) || !File.Exists(fullPath)) {
                ctx.Response.StatusCode = 404;
                ctx.Response.Close();
                return;
            }

            string ext = Path.GetExtension(fullPath);
            string contentType;
            if (!Mime.TryGetValue(ext, out contentType)) contentType = "application/octet-stream";

            ctx.Response.ContentType = contentType;
            ctx.Response.AddHeader("Accept-Ranges", "bytes");
            ctx.Response.AddHeader("Access-Control-Allow-Origin", "*");

            FileInfo fi = new FileInfo(fullPath);
            long totalLen = fi.Length;

            if (method == "HEAD") {
                ctx.Response.StatusCode = 200;
                ctx.Response.ContentLength64 = totalLen;
                ctx.Response.Close();
                return;
            }

            string rangeHeader = ctx.Request.Headers["Range"];
            if (!string.IsNullOrEmpty(rangeHeader) && rangeHeader.StartsWith("bytes=", StringComparison.OrdinalIgnoreCase)) {
                string[] parts = rangeHeader.Substring(6).Split('-');
                long start = 0;
                long end = totalLen - 1;
                if (parts.Length >= 1 && parts[0].Length > 0) long.TryParse(parts[0], out start);
                if (parts.Length >= 2 && parts[1].Length > 0) long.TryParse(parts[1], out end);
                if (end >= totalLen) end = totalLen - 1;

                if (start < 0 || start > end || totalLen == 0) {
                    ctx.Response.StatusCode = 416;
                    ctx.Response.Close();
                    return;
                }

                long chunkLen = end - start + 1;
                ctx.Response.StatusCode = 206;
                ctx.Response.AddHeader("Content-Range", string.Format("bytes {0}-{1}/{2}", start, end, totalLen));
                ctx.Response.ContentLength64 = chunkLen;

                using (FileStream fs = new FileStream(fullPath, FileMode.Open, FileAccess.Read, FileShare.Read)) {
                    fs.Seek(start, SeekOrigin.Begin);
                    byte[] buf = new byte[65536];
                    long rem = chunkLen;
                    while (rem > 0) {
                        int toRead = (int)Math.Min(buf.Length, rem);
                        int read = fs.Read(buf, 0, toRead);
                        if (read <= 0) break;
                        ctx.Response.OutputStream.Write(buf, 0, read);
                        rem -= read;
                    }
                }
            } else {
                ctx.Response.StatusCode = 200;
                ctx.Response.ContentLength64 = totalLen;
                using (FileStream fs = new FileStream(fullPath, FileMode.Open, FileAccess.Read, FileShare.Read)) {
                    fs.CopyTo(ctx.Response.OutputStream, 65536);
                }
            }
            ctx.Response.Close();
        } catch {
            try { ctx.Response.Abort(); } catch {}
        }
    }
}
"@

if (-not ('StaticHttpWorker' -as [type])) {
    Add-Type -TypeDefinition $csCode -Language CSharp
}

Write-Host "Server da luong dang chay tai $prefix (Ctrl+C de dung)"
Start-Process $prefix

try {
    while ($listener.IsListening) {
        $ctx = $listener.GetContext()
        [StaticHttpWorker]::Dispatch($ctx, $root)
    }
} finally {
    if ($listener) {
        $listener.Stop()
        $listener.Close()
    }
}
