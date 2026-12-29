#requires -Version 5.1
<#
.SYNOPSIS
Extract TIFF pages using IrfanView and keep the original as *.tiff-bck.
.EXAMPLE
.\Extract-TiffPages.ps1 -Path 'D:\Scans' -WhatIf
.EXAMPLE
.\Extract-TiffPages.ps1 -Path 'D:\Scans' -Recurse -IrfanView 'C:\Program Files\IrfanView\i_view64.exe'
.NOTES
Outputs: book_0001.tiff, book_0002.tiff, ...; backup: book.tiff-bck.
Existing outputs and backups are never overwritten. Run only one instance per folder.
On failure the original remains in place and the script stops; temporary files
are retained for inspection. IrfanView is required for actual extraction.
#>
[CmdletBinding(SupportsShouldProcess)]
param(
    [Parameter(Mandatory, Position = 0)]
    [string] $Path,
    [string] $IrfanView = 'C:\Work\app\IrfanView\i_view64.exe',
    [switch] $Recurse
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$folder = Get-Item -LiteralPath $Path
if (-not $folder.PSIsContainer) { throw "Not a directory: $Path" }
if (-not $WhatIfPreference) {
    $executable = Get-Item -LiteralPath $IrfanView
    if ($executable.PSIsContainer) { throw "Not an executable: $IrfanView" }
    $IrfanView = $executable.FullName
}

# Snapshot inputs so newly extracted pages cannot enter the current batch.
$files = @(Get-ChildItem -LiteralPath $folder.FullName -File -Recurse:$Recurse |
    Where-Object { $_.Extension -in '.tif', '.tiff' } |
    Sort-Object FullName)

if ($files.Count -eq 0) {
    $hint = if ($Recurse) { '' } else { ' Use -Recurse to include subdirectories.' }
    Write-Warning ("No .tif or .tiff files found in '{0}'.{1}" -f $folder.FullName, $hint)
    return
}

foreach ($file in $files) {
    # On a subsequent run, skip pages whose parent original is already backed up.
    if ($file.BaseName -match '^(.*)_\d{4,}$') {
        $parentBackup = Join-Path $file.DirectoryName ($Matches[1] + '.tiff-bck')
        if (Test-Path -LiteralPath $parentBackup) {
            Write-Verbose "Skipping extracted page: $($file.FullName)"
            continue
        }
    }

    $backup = Join-Path $file.DirectoryName ($file.BaseName + '.tiff-bck')
    if (Test-Path -LiteralPath $backup) { throw "Backup already exists: $backup" }
    if (-not $PSCmdlet.ShouldProcess($file.FullName, 'Extract all pages and rename original to *.tiff-bck')) {
        continue
    }

    $staging = Join-Path ([IO.Path]::GetTempPath()) ('irfan-tiff-' + [guid]::NewGuid().ToString('N'))
    $null = New-Item -ItemType Directory -Path $staging
    try {
        $arguments = '"{0}" /tifc=1 /silent /extract=("{1}",tif) /cmdexit' -f $file.FullName, $staging
        $process = Start-Process -FilePath $IrfanView -ArgumentList $arguments -Wait -PassThru -WindowStyle Hidden
        if ($process.ExitCode -ne 0) { throw "IrfanView exit code: $($process.ExitCode)" }

        # Natural sort preserves page order even if IrfanView uses unpadded numbers.
        $pages = @(Get-ChildItem -LiteralPath $staging -File |
            Where-Object { $_.Extension -in '.tif', '.tiff' } |
            Sort-Object { [regex]::Replace($_.Name, '\d+', { param($m) $m.Value.PadLeft(20, '0') }) })
        if ($pages.Count -eq 0) { throw 'IrfanView did not produce any TIFF pages.' }
        if (@($pages | Where-Object { $_.Length -eq 0 }).Count -gt 0) {
            throw 'IrfanView produced an empty page.'
        }

        $destinations = @(for ($i = 0; $i -lt $pages.Count; $i++) {
            Join-Path $file.DirectoryName ('{0}_{1:D4}.tif' -f $file.BaseName, ($i + 1))
        })
        foreach ($destination in $destinations) {
            if (Test-Path -LiteralPath $destination) { throw "Output already exists: $destination" }
        }

        for ($i = 0; $i -lt $pages.Count; $i++) {
            # The two-argument Move never overwrites an existing destination.
            [IO.File]::Move($pages[$i].FullName, $destinations[$i])
        }
        [IO.File]::Move($file.FullName, $backup)
    }
    catch {
        throw "Failed: $($file.FullName). Original was not removed. Inspect output folder and staging folder '$staging'. $($_.Exception.Message)"
    }

    [IO.Directory]::Delete($staging)
    Write-Host ("{0}: {1} pages; backup: {2}" -f $file.Name, $pages.Count, $backup)
}
