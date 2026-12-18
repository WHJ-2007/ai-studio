Set ws = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
base = fso.GetParentFolderName(WScript.ScriptFullName)
ws.CurrentDirectory = base
ws.Run """" & base & "\launch.bat""", 0, False
