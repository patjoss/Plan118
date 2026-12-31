; Schalter für die Verteilung durch die IT, zum Beispiel:
;   Plan118-0.46.0-Windows.exe /S /allusers /SPEICHERORT="\\server\feuerwehr" /UPDATES=aus
; Sie landen in der Registrierung (HKLM bei /allusers, sonst HKCU). desktop/vorgaben.js liest sie beim Start.
!macro vorgabe SCHALTER NAME
  ClearErrors
  ${GetOptions} $R0 "/${SCHALTER}=" $R1
  ${IfNot} ${Errors}
    WriteRegExpandStr SHCTX "Software\Plan118\Vorgaben" "${NAME}" "$R1"
  ${EndIf}
!macroend

!macro customInstall
  Push $R0
  Push $R1
  ${GetParameters} $R0
  !insertmacro vorgabe "SPEICHERORT" "Speicherort"
  !insertmacro vorgabe "ARBEITSORDNER" "Arbeitsordner"
  !insertmacro vorgabe "VEROEFFENTLICHUNGSORDNER" "Veroeffentlichungsordner"
  !insertmacro vorgabe "UPDATES" "Updates"
  ClearErrors
  Pop $R1
  Pop $R0
!macroend
