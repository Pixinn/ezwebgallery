
;/////////
; INCLUDES
;/////////
!include LogicLib.nsh       ; Use more familiar flow control
!include x64.nsh
!include Win\COM.nsh           ; IShellLink, to read the target of a shortcut

!include .\version.nsh

;//////////////////
; GLOBALS VARS
;/////////////////
Var VCREDISTRETURNED

;--------------------------------

; The name of the installer
Name "EZWebGallery ${BUILD_DATE}"

; The file to write
OutFile "Setup_EZWebGallery_${BUILD_DATE}.exe"

; The default installation directory
InstallDir $PROGRAMFILES64\EZWebGallery\${BUILD_DATE}

; Request application privileges for Windows Vista and newer
RequestExecutionLevel admin

;Some infos
VIProductVersion "${VERSION}.0.0"
VIAddVersionKey "ProductName" "EZWebGallery"
VIAddVersionKey "Comments" "The Free and easy web gallery generator."
VIAddVersionKey "CompanyName" "http://www.ezwebgallery.com"
VIAddVersionKey "LegalCopyright" "GPL v3"
VIAddVersionKey "FileVersion" "${BUILD_DATE}"

;--------------------------------

;Install pages
Page license
Page components
Page directory
Page instfiles

;Unistall pages
UninstPage uninstConfirm
UninstPage instfiles


LicenseData "..\common\GPL_v3.txt"

SetCompressor /SOLID /FINAL lzma
;--------------------------------


; Fails on 32 bit systems
function .onInit
    ${IfNot} ${RunningX64}
        Abort 'Abording: EZWebGallery requires a 64bit Windows.'
    ${EndIf}
functionEnd

; The Visual C++ redistributable may require a restart
function .onInstSuccess
    IfRebootFlag 0 noreboot
        MessageBox MB_YESNO|MB_ICONQUESTION "The Visual C++ runtime was updated: Windows has to be restarted before using EZWebGallery.$\r$\nRestart now?" IDNO noreboot
        Reboot
    noreboot:
functionEnd


; The stuff to install (required
Section "EZWebGallery"
  
  ;Required (read only)
  SectionIn RO

  ;Install or update the Visual C++ runtime: it must be at least as recent as the compiler used
  ;to build EZWebGallery, an older one being already installed is not enough.
  Call InstallVCRedist

  ;Set output path to the installation directory.
  SetOutPath $INSTDIR
  
  ;Files to copy
  SetOverwrite on
  File /r ..\..\..\distribution\windows\*
  
  ;Write the installation path into the registry
  WriteRegStr HKLM SOFTWARE\EZWebGallery_${BUILD_DATE} "Install_Dir" "$INSTDIR"
  WriteRegDWORD HKLM SOFTWARE\EZWebGallery_${BUILD_DATE} "Installed" 0x1
  
  ; Write the uninstall keys for Windows
  WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\EZWebGallery_${BUILD_DATE}" "DisplayName" "EZWebGallery_${BUILD_DATE}"
  WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\EZWebGallery_${BUILD_DATE}" "UninstallString" '"$INSTDIR\uninstall.exe"'
  WriteRegDWORD HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\EZWebGallery_${BUILD_DATE}" "NoModify" 1
  WriteRegDWORD HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\EZWebGallery_${BUILD_DATE}" "NoRepair" 1
  WriteUninstaller "uninstall.exe"

SectionEnd ; end the section

; Optional section (can be disabled by the user)
Section "Start Menu Shortcuts"
  SetShellVarContext all
  CreateDirectory "$SMPROGRAMS\EZWebGallery\${BUILD_DATE}"   ;The context of this constant (All Users or Current user) depends on the SetShellVarContext setting. The default is the current user.
  CreateShortCut "$SMPROGRAMS\EZWebGallery\${BUILD_DATE}\Uninstall.lnk" "$INSTDIR\uninstall.exe" "" "$INSTDIR\uninstall.exe" 0
  CreateShortCut "$SMPROGRAMS\EZWebGallery\${BUILD_DATE}\EZWebGallery.lnk" "$INSTDIR\EZWebGallery.exe" "" "$INSTDIR\EZWebGallery.exe" 0
SectionEnd

Section "Desktop Shortcut"
    SetShellVarContext all
    CreateShortCut "$DESKTOP\EZWebGallery.lnk" "$INSTDIR\EZWebGallery.exe" "" "$INSTDIR\EZWebGallery.exe" 0
SectionEnd




; Install the Visual C++ 2015-2022 redistributable (x64), which does nothing if the same or a newer
; version is already installed. VC_redist.x64.exe must be at least as recent as the MSVC toolset
; that built EZWebGallery: download the latest one from https://aka.ms/vs/17/release/vc_redist.x64.exe
Function InstallVcRedist

    SetOutPath '$TEMP'
    SetOverwrite on
    File "VC_redist.x64.exe"
    DetailPrint "Installing the Visual C++ redistributable..."
    ExecWait '"$TEMP\VC_redist.x64.exe" /install /quiet /norestart' $VCREDISTRETURNED
    DetailPrint "Visual C++ redistributable installer returned $VCREDISTRETURNED"
    Delete "$TEMP\VC_redist.x64.exe"

    ; 0: installed, 1638: a newer version is already installed, 3010: installed, a restart is required
    ${If} $VCREDISTRETURNED == 3010
        SetRebootFlag true
    ${ElseIf} $VCREDISTRETURNED != 0
    ${AndIf} $VCREDISTRETURNED != 1638
        Abort 'Aborting: the Visual C++ redistributable was not installed (error $VCREDISTRETURNED).'
    ${EndIf}

FunctionEnd



; The desktop shortcut is shared by all the installed versions: it is only deleted if it launches the
; version being uninstalled. When its target can't be read, it is kept.
Function un.DeleteDesktopShortcut

    StrCpy $2 "" ; target of the shortcut
    !insertmacro ComHlpr_CreateInProcInstance ${CLSID_ShellLink} ${IID_IShellLink} r0 ""
    ${If} $0 P<> 0
        ${IUnknown::QueryInterface} $0 '("${IID_IPersistFile}",.r1)'
        ${If} $1 P<> 0
            ${IPersistFile::Load} $1 '("$DESKTOP\EZWebGallery.lnk",${STGM_READ}).r3'
            ${If} $3 = 0
                ${IShellLink::GetPath} $0 '(.r2,${NSIS_MAX_STRLEN},p0,0)'
            ${EndIf}
            ${IUnknown::Release} $1 ""
        ${EndIf}
        ${IUnknown::Release} $0 ""
    ${EndIf}

    ${If} $2 == "$INSTDIR\EZWebGallery.exe" ; not case sensitive
        Delete "$DESKTOP\EZWebGallery.lnk"
    ${EndIf}

FunctionEnd


Section "Uninstall"
  
  ; Remove registry keys
  DeleteRegKey HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\EZWebGallery_${BUILD_DATE}"
  DeleteRegKey HKLM "SOFTWARE\EZWebGallery_${BUILD_DATE}"

  SetShellVarContext all
  
  ; Delete Files
  Delete "$INSTDIR\*.*"
  ; Qt's runtime, deployed by windeployqt (Qt 6)
  RMDir /r "$INSTDIR\generic" ; /recursive
  RMDir /r "$INSTDIR\iconengines"
  RMDir /r "$INSTDIR\imageformats"
  RMDir /r "$INSTDIR\networkinformation"
  RMDir /r "$INSTDIR\platforms"
  RMDir /r "$INSTDIR\qml"
  RMDir /r "$INSTDIR\qmltooling"
  RMDir /r "$INSTDIR\resources"
  RMDir /r "$INSTDIR\styles"
  RMDir /r "$INSTDIR\tls"
  RMDir /r "$INSTDIR\translations"
  RMDir /r "$INSTDIR\data"
  ;non recursive because user could have personnal skins here
  Delete "$INSTDIR\skins\Autumn.skin"
  RMDir /r "$INSTDIR\skins\Autumn_files"
  Delete "$INSTDIR\skins\BlackBoard.skin"
  RMDir /r "$INSTDIR\skins\BlackBoard_files"
  Delete "$INSTDIR\skins\default.skin"
  RMDir /r "$INSTDIR\skins\default_files"
  Delete "$INSTDIR\skins\Exemple_Highlight.skin"
  RMDir /r "$INSTDIR\skins\Exemple_Highlight_files"
  Delete "$INSTDIR\skins\Fullscreen_Simple.skin"
  RMDir /r "$INSTDIR\skins\Fullscreen_Simple_files"
  Delete "$INSTDIR\skins\Moria.skin"
  RMDir /r "$INSTDIR\skins\Moria_files"
  Delete "$INSTDIR\skins\Orient.skin"
  RMDir /r "$INSTDIR\skins\Orient_files"
  Delete "$INSTDIR\skins\WhitePaper.skin"
  RMDir /r "$INSTDIR\skins\WhitePaper_files"
  Delete "$INSTDIR\skins\Winter.skin"
  RMDir /r "$INSTDIR\skins\Winter_files"
  RMDir "$INSTDIR\skins"
  
  ; Remove shortcuts, if any
  Delete "$SMPROGRAMS\EZWebGallery\${BUILD_DATE}\*.*"
  Call un.DeleteDesktopShortcut

  ; Remove directories used
  RMDir /r "$SMPROGRAMS\EZWebGallery\${BUILD_DATE}"
  RMDir    "$SMPROGRAMS\EZWebGallery\" ;will only delete the folder if it is empty
  RMDir "$INSTDIR" ;will only delete the folder if it is empty (user can have personnal skin inside)
  RMDir  "$INSTDIR\.." ;will only delete the folder if it is empty : MAY BE ON FILESYSTEM --> NEVER PUT /r !!!!!!

SectionEnd
