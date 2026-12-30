!include "nsDialogs.nsh"

!macro customHeader
  !define MUI_ABORTWARNING
  !ifndef MUI_BGCOLOR
    !define MUI_BGCOLOR "702638"
  !endif
  !ifndef MUI_TEXTCOLOR
    !define MUI_TEXTCOLOR "FFFFFF"
  !endif
!macroend

!macro customWelcomePage
  Var ZanounWelcomeAllUsers
  Var ZanounWelcomeCurrentUser

  Page custom ZanounWelcomeCreate ZanounWelcomeLeave

  Function ZanounWelcomeCreate
    !insertmacro MUI_HEADER_TEXT "Zanoun Setup" "Installation options"

    nsDialogs::Create 1018
    Pop $0
    SetCtlColors $0 0xFFFFFF 0x702638

    ${NSD_CreateLabel} 24u 8u 300u 28u "Choose how Zanoun should be installed"
    Pop $1
    SetCtlColors $1 0xFFFFFF 0x702638
    CreateFont $2 "Segoe UI" 15 700
    SendMessage $1 ${WM_SETFONT} $2 1

    ${NSD_CreateLabel} 24u 39u 300u 22u "Select the installation scope for this computer."
    Pop $1
    SetCtlColors $1 0xF5DFB1 0x702638
    CreateFont $2 "Segoe UI" 10 400
    SendMessage $1 ${WM_SETFONT} $2 1

    ${NSD_CreateRadioButton} 30u 66u 290u 26u "Anyone who uses this computer (all users)"
    Pop $ZanounWelcomeAllUsers
    SetCtlColors $ZanounWelcomeAllUsers 0xFFFFFF 0x702638
    CreateFont $2 "Segoe UI" 10 400
    SendMessage $ZanounWelcomeAllUsers ${WM_SETFONT} $2 1

    ${NSD_CreateRadioButton} 30u 97u 290u 26u "Only for me"
    Pop $ZanounWelcomeCurrentUser
    SetCtlColors $ZanounWelcomeCurrentUser 0xFFFFFF 0x702638
    CreateFont $2 "Segoe UI" 10 400
    SendMessage $ZanounWelcomeCurrentUser ${WM_SETFONT} $2 1

    SendMessage $ZanounWelcomeCurrentUser ${BM_SETCHECK} ${BST_CHECKED} 0

    ${NSD_CreateLabel} 24u 127u 300u 18u "Your choice sets the installation scope for Zanoun."
    Pop $1
    SetCtlColors $1 0xF5DFB1 0x702638
    CreateFont $2 "Segoe UI" 9 400
    SendMessage $1 ${WM_SETFONT} $2 1

    nsDialogs::Show
  FunctionEnd

  Function ZanounWelcomeLeave
    SendMessage $ZanounWelcomeAllUsers ${BM_GETCHECK} 0 0 $0
    ${If} $0 == ${BST_CHECKED}
      StrCpy $isForceMachineInstall "1"
      StrCpy $isForceCurrentInstall "0"
    ${Else}
      StrCpy $isForceMachineInstall "0"
      StrCpy $isForceCurrentInstall "1"
    ${EndIf}
  FunctionEnd
!macroend

!macro customPageAfterChangeDir
  !include "StrContains.nsh"

  Var ZanounDirectoryEdit
  Var ZanounDirectoryBrowse

  Page custom ZanounDirectoryCreate ZanounDirectoryLeave

  Function ZanounDirectoryCreate
    !insertmacro MUI_HEADER_TEXT "Zanoun Setup" "Choose installation location"

    nsDialogs::Create 1018
    Pop $0
    SetCtlColors $0 0xFFFFFF 0x702638

    ${NSD_CreateLabel} 24u 8u 300u 28u "Where should Zanoun be installed?"
    Pop $1
    SetCtlColors $1 0xFFFFFF 0x702638
    CreateFont $2 "Segoe UI" 15 700
    SendMessage $1 ${WM_SETFONT} $2 1

    ${NSD_CreateLabel} 24u 39u 300u 22u "Choose a destination folder for the Zanoun application."
    Pop $1
    SetCtlColors $1 0xF5DFB1 0x702638
    CreateFont $2 "Segoe UI" 10 400
    SendMessage $1 ${WM_SETFONT} $2 1

    ${NSD_CreateText} 24u 66u 220u 26u "$INSTDIR"
    Pop $ZanounDirectoryEdit
    SetCtlColors $ZanounDirectoryEdit 0x702638 0xFFFFFF
    CreateFont $2 "Segoe UI" 10 400
    SendMessage $ZanounDirectoryEdit ${WM_SETFONT} $2 1

    ${NSD_CreateButton} 254u 66u 58u 26u "Browse"
    Pop $ZanounDirectoryBrowse
    SetCtlColors $ZanounDirectoryBrowse 0x702638 0xD5B58C
    CreateFont $2 "Segoe UI" 9 600
    SendMessage $ZanounDirectoryBrowse ${WM_SETFONT} $2 1
    ${NSD_OnClick} $ZanounDirectoryBrowse ZanounBrowseFolder

    ${NSD_CreateLabel} 24u 103u 300u 40u "The selected folder will be prepared with the Zanoun application files and desktop shortcuts."
    Pop $1
    SetCtlColors $1 0xF5DFB1 0x702638
    CreateFont $2 "Segoe UI" 9 400
    SendMessage $1 ${WM_SETFONT} $2 1

    nsDialogs::Show
  FunctionEnd

  Function ZanounBrowseFolder
    nsDialogs::SelectFolderDialog "Select the Zanoun installation folder" "$INSTDIR"
    Pop $0
    ${If} $0 != ""
      ${NSD_SetText} $ZanounDirectoryEdit "$0"
    ${EndIf}
  FunctionEnd

  Function ZanounDirectoryLeave
    ${NSD_GetText} $ZanounDirectoryEdit $INSTDIR
    ${If} $INSTDIR == ""
      StrCpy $INSTDIR "$PROGRAMFILES64\Zanoun"
    ${EndIf}

    ${StrContains} $0 "${APP_FILENAME}" "$INSTDIR"
    ${If} $0 == ""
      StrCpy $INSTDIR "$INSTDIR\${APP_FILENAME}"
    ${EndIf}
  FunctionEnd
!macroend

!macro customFinishPage
  Var ZanounRunApp

  Page custom ZanounFinishCreate ZanounFinishLeave

  Function ZanounFinishCreate
    !insertmacro MUI_HEADER_TEXT "Zanoun Setup" "Setup complete"

    nsDialogs::Create 1018
    Pop $0
    SetCtlColors $0 0xFFFFFF 0x702638

    ${NSD_CreateLabel} 24u 8u 300u 32u "Zanoun has been installed"
    Pop $1
    SetCtlColors $1 0xFFFFFF 0x702638
    CreateFont $2 "Segoe UI" 16 700
    SendMessage $1 ${WM_SETFONT} $2 1

    ${NSD_CreateLabel} 24u 46u 300u 36u "The application is ready. Close setup or launch Zanoun now."
    Pop $1
    SetCtlColors $1 0xF5DFB1 0x702638
    CreateFont $2 "Segoe UI" 10 400
    SendMessage $1 ${WM_SETFONT} $2 1

    ${NSD_CreateCheckbox} 24u 94u 300u 26u "Run Zanoun after closing setup"
    Pop $ZanounRunApp
    SetCtlColors $ZanounRunApp 0xFFFFFF 0x702638
    CreateFont $2 "Segoe UI" 10 400
    SendMessage $ZanounRunApp ${WM_SETFONT} $2 1
    SendMessage $ZanounRunApp ${BM_SETCHECK} ${BST_CHECKED} 0

    nsDialogs::Show
  FunctionEnd

  Function ZanounFinishLeave
    SendMessage $ZanounRunApp ${BM_GETCHECK} 0 0 $0
    ${If} $0 == ${BST_CHECKED}
      Call ZanounStartApp
    ${EndIf}
  FunctionEnd

  Function ZanounStartApp
    ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" ""
  FunctionEnd
!macroend

!macro customCreateShortcuts
  ; Remove links created by previous versions so Windows refreshes their icon cache.
  Delete "$DESKTOP\${PRODUCT_NAME}.lnk"
  Delete "$SMPROGRAMS\$STARTMENU_FOLDER\${PRODUCT_NAME}.lnk"
  Delete "$INSTDIR\Zanoun-icon.ico"

  SetOutPath "$INSTDIR"

  ; A new icon filename prevents Windows from reusing the legacy shortcut icon cache.
  ${If} ${FileExists} "$INSTDIR\resources\icon.ico"
    Delete "$INSTDIR\ZANOUN_Premium_Desktop_Icon.ico"
    CopyFiles /SILENT "$INSTDIR\resources\icon.ico" "$INSTDIR\ZANOUN_Premium_Desktop_Icon.ico"
  ${EndIf}

  ${If} ${FileExists} "$INSTDIR\ZANOUN_Premium_Desktop_Icon.ico"
    CreateShortCut "$DESKTOP\${PRODUCT_NAME}.lnk" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" "" "$INSTDIR\ZANOUN_Premium_Desktop_Icon.ico" 0
    CreateShortCut "$SMPROGRAMS\$STARTMENU_FOLDER\${PRODUCT_NAME}.lnk" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" "" "$INSTDIR\ZANOUN_Premium_Desktop_Icon.ico" 0
  ${Else}
    CreateShortCut "$DESKTOP\${PRODUCT_NAME}.lnk" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" "" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" 0
    CreateShortCut "$SMPROGRAMS\$STARTMENU_FOLDER\${PRODUCT_NAME}.lnk" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" "" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" 0
  ${EndIf}

  ; Ask Windows Explorer to reload icon associations immediately after upgrade.
  ExecWait '"$SYSDIR\ie4uinit.exe" -show' $0
!macroend

!macro customDeleteShortcuts
  Delete "$DESKTOP\${PRODUCT_NAME}.lnk"
  Delete "$SMPROGRAMS\$STARTMENU_FOLDER\${PRODUCT_NAME}.lnk"
  Delete "$INSTDIR\Zanoun-icon.ico"
  Delete "$INSTDIR\ZANOUN_Premium_Desktop_Icon.ico"
!macroend
