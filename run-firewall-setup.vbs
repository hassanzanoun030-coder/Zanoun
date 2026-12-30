Set objShell = CreateObject("Shell.Application")
Set objFSO = CreateObject("Scripting.FileSystemObject")

' Try both locations
strBatFile1 = "e:\8-4-2026\factorycore 1.1.1\firewall-setup.bat"
strBatFile2 = "C:\Program Files\FactoryCore\resources\firewall-setup.bat"

If objFSO.FileExists(strBatFile1) Then
    objShell.ShellExecute strBatFile1, "", "", "runas", 1
ElseIf objFSO.FileExists(strBatFile2) Then
    objShell.ShellExecute strBatFile2, "", "", "runas", 1
Else
    MsgBox "Firewall setup file not found", vbCritical
End If
