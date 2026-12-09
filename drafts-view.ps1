#!/usr/bin/env pwsh

param(
    [Parameter(ValueFromRemainingArguments = $true)]
    [string[]]$JekyllArguments
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

Write-Host "see https://jekyllrb.com/docs/posts/"

$RepoRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location (Join-Path $RepoRoot "docs")

# Ensure Ruby/Bundler are on PATH. The RubyInstaller adds them for new shells,
# but if this session was started before install, locate a Ruby bin dir.
if (-not (Get-Command bundle -ErrorAction SilentlyContinue)) {
    $rubyBin = Get-ChildItem -Path "C:\" -Directory -Filter "Ruby*-x64" -ErrorAction SilentlyContinue |
        Sort-Object Name -Descending |
        ForEach-Object { Join-Path $_.FullName "bin" } |
        Where-Object {
            (Test-Path (Join-Path $_ "bundle.bat")) -or
            (Test-Path (Join-Path $_ "bundle.cmd"))
        } |
        Select-Object -First 1
    if ($rubyBin) {
        $env:PATH = $rubyBin + [IO.Path]::PathSeparator + $env:PATH
    }
    else {
        if (-not (Get-Command wsl -ErrorAction SilentlyContinue)) {
            throw "Ruby/Bundler not found. Install Ruby with Bundler, or configure Ruby in Ubuntu on WSL as described in README.md."
        }

        $wslDocsPath = & wsl --distribution Ubuntu --exec wslpath -a (Get-Location).Path
        if ($LASTEXITCODE -ne 0) {
            throw "Could not resolve the docs directory in Ubuntu on WSL. Check that the Ubuntu distribution is installed and available."
        }

        Write-Host "Using Ruby/Bundler in Ubuntu on WSL."
        $serveScript = @'
set -euo pipefail
cd -- "$1"
shift
if command -v bundle >/dev/null 2>&1; then
    bundler=bundle
elif command -v bundle3.2 >/dev/null 2>&1; then
    bundler=bundle3.2
else
    echo "Ruby/Bundler not found in Ubuntu on WSL. See README.md for local development setup." >&2
    exit 1
fi
"$bundler" config set --local path "vendor/bundle"
"$bundler" config set --local disable_shared_gems true
"$bundler" check >/dev/null 2>&1 || "$bundler" install
exec "$bundler" exec jekyll serve -D "$@"
'@
        & wsl --distribution Ubuntu --exec bash -lc ($serveScript.Replace("`r", "")) -- $wslDocsPath.Trim() @JekyllArguments
        exit $LASTEXITCODE
    }
}

$env:GEM_HOME = Join-Path $HOME ".gem"
$env:GEM_PATH = Join-Path $HOME ".gem"
$env:PATH = (Join-Path $env:GEM_HOME "bin") + [IO.Path]::PathSeparator + $env:PATH

bundle config set --local path "vendor/bundle" | Out-Null
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
bundle config set --local disable_shared_gems true | Out-Null
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

bundle check *> $null
if ($LASTEXITCODE -ne 0) {
    bundle install
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

bundle exec jekyll serve -D @JekyllArguments
exit $LASTEXITCODE
