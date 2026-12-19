; Needle — Windows installer (per-user, no admin needed)
Unicode true
!include "MUI2.nsh"
!ifndef VERSION
  !define VERSION "1.0.0"
!endif
Name "Needle"
OutFile "../dist/Needle-Setup-${VERSION}-x64.exe"
InstallDir "$LOCALAPPDATA\Programs\Needle"
InstallDirRegKey HKCU "Software\Needle" "InstallDir"
RequestExecutionLevel user
SetCompressor /SOLID lzma
BrandingText "Needle ${VERSION}"
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "Needle"
VIAddVersionKey "FileDescription" "Needle Setup"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" "Needle"

!define MUI_ICON "icon.ico"
!define MUI_UNICON "icon.ico"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "Welcome to Needle"
!define MUI_WELCOMEPAGE_TEXT "Needle puts your music at the top of your screen: an island with the song that's playing, lyrics, Beat Glow, keyboard sounds and more.$\r$\n$\r$\nClick Next to continue."
!define MUI_FINISHPAGE_RUN "$INSTDIR\Needle.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Open Needle"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

!define UNINST_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\Needle"

Section "Needle" SecMain
  SectionIn RO
  nsExec::Exec 'taskkill /IM Needle.exe /F'
  Sleep 400
  SetOutPath "$INSTDIR"
  RMDir /r "$INSTDIR\resources"
  File /r "../dist/win-unpacked/*.*"
  WriteUninstaller "$INSTDIR\Uninstall Needle.exe"
  CreateShortcut "$SMPROGRAMS\Needle.lnk" "$INSTDIR\Needle.exe"
  CreateShortcut "$DESKTOP\Needle.lnk" "$INSTDIR\Needle.exe"
  WriteRegStr HKCU "Software\Needle" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "${UNINST_KEY}" "DisplayName" "Needle"
  WriteRegStr HKCU "${UNINST_KEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNINST_KEY}" "Publisher" "Needle"
  WriteRegStr HKCU "${UNINST_KEY}" "DisplayIcon" "$INSTDIR\Needle.exe"
  WriteRegStr HKCU "${UNINST_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINST_KEY}" "UninstallString" '"$INSTDIR\Uninstall Needle.exe"'
  WriteRegDWORD HKCU "${UNINST_KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINST_KEY}" "NoRepair" 1
SectionEnd

Section "Uninstall"
  nsExec::Exec 'taskkill /IM Needle.exe /F'
  Sleep 400
  Delete "$SMPROGRAMS\Needle.lnk"
  Delete "$DESKTOP\Needle.lnk"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "app.needle.desktop"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Needle"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "${UNINST_KEY}"
  DeleteRegKey HKCU "Software\Needle"
SectionEnd
