# Unit tests of tools\build-apk.ps1 (Pester 3.4, shipped with Windows PowerShell):
#   Invoke-Pester .\tools\tests
. (Join-Path (Split-Path $PSScriptRoot -Parent) 'build-apk.ps1')

function New-TempFile([string]$Content) {
    $path = [System.IO.Path]::GetTempFileName()
    [System.IO.File]::WriteAllText($path, $Content)
    return $path
}

Describe 'Get-AppVersion' {
    It 'reads expo.version from app.json' {
        $file = New-TempFile '{ "expo": { "name": "Splatia", "version": "1.2.3" } }'
        Get-AppVersion $file | Should Be '1.2.3'
        Remove-Item $file
    }
}

Describe 'Get-TargetArchitectures' {
    It 'builds for 32-bit and 64-bit ARM phones by default' {
        (Get-TargetArchitectures $false) -join ',' | Should Be 'armeabi-v7a,arm64-v8a'
    }
    It 'adds the x86 emulators on request' {
        (Get-TargetArchitectures $true) -join ',' | Should Be 'armeabi-v7a,arm64-v8a,x86,x86_64'
    }
}

Describe 'Set-GradleArchitectures' {
    It 'replaces the existing line' {
        $file = New-TempFile "a=1`nreactNativeArchitectures=armeabi-v7a,arm64-v8a,x86,x86_64`nb=2`n"
        Set-GradleArchitectures $file @('arm64-v8a')
        $text = [System.IO.File]::ReadAllText($file)
        $text | Should Be "a=1`nreactNativeArchitectures=arm64-v8a`nb=2`n"
        Remove-Item $file
    }
    It 'adds the line when it is missing' {
        $file = New-TempFile "a=1`n"
        Set-GradleArchitectures $file @('arm64-v8a', 'x86_64')
        [System.IO.File]::ReadAllText($file) | Should Be "a=1`nreactNativeArchitectures=arm64-v8a,x86_64`n"
        Remove-Item $file
    }
}

Describe 'Add-CmakeObjectPathLimit' {
    $gradle = "android {`n    defaultConfig {`n        applicationId 'x'`n    }`n}`n"
    It 'inserts the CMake argument at the top of defaultConfig' {
        $file = New-TempFile $gradle
        Add-CmakeObjectPathLimit $file
        $expected = "android {`n    defaultConfig {`n" +
            "        externalNativeBuild { cmake { arguments `"-DCMAKE_OBJECT_PATH_MAX=240`" } }`n" +
            "        applicationId 'x'`n    }`n}`n"
        [System.IO.File]::ReadAllText($file) | Should Be $expected
        Remove-Item $file
    }
    It 'does nothing the second time' {
        $file = New-TempFile $gradle
        Add-CmakeObjectPathLimit $file
        $once = [System.IO.File]::ReadAllText($file)
        Add-CmakeObjectPathLimit $file
        [System.IO.File]::ReadAllText($file) | Should Be $once
        Remove-Item $file
    }
    It 'refuses a file without defaultConfig' {
        $file = New-TempFile "android {`n}`n"
        { Add-CmakeObjectPathLimit $file } | Should Throw
        Remove-Item $file
    }
}

Describe 'Get-KeytoolFingerprints' {
    $fingerprint = (@('AB') * 32) -join ':'
    It 'reads the SHA-256 fingerprints, English or French' {
        $listing = @(
            'Keystore type: JKS',
            "Certificate fingerprint (SHA-256): $fingerprint",
            "Empreinte du certificat (SHA-256) : $($fingerprint.Replace('AB', 'CD'))"
        )
        $found = Get-KeytoolFingerprints $listing
        $found.Count | Should Be 2
        $found.ContainsKey($fingerprint) | Should Be $true
    }
    It 'matches the fingerprint computed from a certificate' {
        $bytes = [byte[]](1, 2, 3)
        $computed = Get-Sha256Fingerprint $bytes
        $computed | Should Match '^([0-9A-F]{2}:){31}[0-9A-F]{2}$'
        (Get-KeytoolFingerprints @("SHA-256 (SHA-256): $computed")).ContainsKey($computed) | Should Be $true
    }
}
