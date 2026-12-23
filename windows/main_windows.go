package main

import (
	"os"
	"os/exec"
	"path/filepath"
	"syscall"
	"unsafe"
)

const home = "https://sona-moments.vercel.app/"

func wide(s string) *uint16 {
	p, err := syscall.UTF16PtrFromString(s)
	if err != nil {
		panic(err)
	}
	return p
}

func main() {
	for _, root := range []string{"ProgramFiles(x86)", "ProgramW6432", "ProgramFiles", "LOCALAPPDATA"} {
		dir := os.Getenv(root)
		if !filepath.IsAbs(dir) {
			continue
		}
		edge := filepath.Join(dir, "Microsoft", "Edge", "Application", "msedge.exe")
		if info, err := os.Stat(edge); err == nil && !info.IsDir() {
			if exec.Command(edge, "--app="+home, "--window-size=510,840").Start() == nil {
				return
			}
		}
	}
	open := syscall.NewLazyDLL("shell32.dll").NewProc("ShellExecuteW")
	code, _, _ := open.Call(0, uintptr(unsafe.Pointer(wide("open"))), uintptr(unsafe.Pointer(wide(home))), 0, 0, 1)
	if code <= 32 {
		syscall.NewLazyDLL("user32.dll").NewProc("MessageBoxW").Call(0, uintptr(unsafe.Pointer(wide("Không mở được trình duyệt. Hãy mở "+home))), uintptr(unsafe.Pointer(wide("Sona"))), 16)
	}
}
