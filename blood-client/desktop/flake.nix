{
  description = "Experimental native Blood nanosync desktop development (Linux x86_64)";
  inputs.nixpkgs.url = "github:NixOS/nixpkgs/c59305bab2065cfecc4944690d9eedbb56f3a9fa";
  inputs.quickjs-regexp = {
    url = "github:quickjs-ng/quickjs/f7a7f0748a4a9fa05e6efc3a2c9e5c6eaefaba7a";
    flake = false;
  };
  outputs = { nixpkgs, quickjs-regexp, ... }:
    let
      pkgs = nixpkgs.legacyPackages.x86_64-linux;
      wgpu = pkgs.fetchzip {
        url = "https://github.com/gfx-rs/wgpu-native/releases/download/v29.0.1.1/wgpu-linux-x86_64-release.zip";
        hash = "sha256-/EJ6yy1PETqcny5d2ZM2ZJ5VgVTDvqGaSSmIvqamcwM=";
        stripRoot = false;
      };
      regexp = pkgs.stdenv.mkDerivation {
        pname = "nanosync-libregexp";
        version = "f7a7f074";
        src = quickjs-regexp;
        dontConfigure = true;
        buildPhase = ''
          $CC -O2 -fPIC -c libregexp.c libunicode.c
          $AR rcs libnanosync_regexp.a libregexp.o libunicode.o
        '';
        installPhase = ''
          mkdir -p $out/lib $out/include $out/share/licenses/nanosync-libregexp
          cp libnanosync_regexp.a $out/lib/
          cp libregexp.h libunicode.h $out/include/
          cp LICENSE $out/share/licenses/nanosync-libregexp/
        '';
      };
      libraries = with pkgs; [ wayland libxkbcommon libxcb freetype harfbuzz fontconfig dbus
        libunistring openssl sqlite curl llhttp regexp ];
      linkFlags = pkgs.lib.concatMapStringsSep " " (p: "-L${pkgs.lib.getLib p}/lib -Wl,-rpath,${pkgs.lib.getLib p}/lib") libraries;
      driver = pkgs.writeText "blood-desktop-cc" ''
        #!${pkgs.bash}/bin/bash
        # pkg/ui emits its allowlisted ELF .deplibs entries with file-scope assembly.
        ui_native=false
        for arg in "$@"; do
          case "$arg" in
            */linux/shell_linux.c|*/linux/wgpu_linux.c|*/linux/text_linux.c|*/linux/a11y_linux.c|*/linux/protocols_linux.c) ui_native=true ;;
          esac
        done
        args=()
        for arg in "$@"; do
          if "$ui_native" && [ "$arg" = -fno-gnu-inline-asm ]; then
            args+=(-fgnu-inline-asm)
          else
            args+=("$arg")
          fi
        done
        export NIX_CFLAGS_COMPILE="''${NIX_CFLAGS_COMPILE:-} -resource-dir=@out@/lib/clang/21"
        exec ${pkgs.clang}/bin/clang -DUI_LINUX_HAS_WGPU=1 \
          -isystem @out@/lib/clang/21/include -isystem @out@/include -isystem @out@/include/freetype2 \
          -isystem @out@/include/harfbuzz -isystem @out@/include/dbus-1.0 \
          -L${wgpu}/lib -Wl,-rpath,${wgpu}/lib ${linkFlags} "''${args[@]}"
      '';
      # Blood 0.0.23 recognizes a compiler's own include tree, not arbitrary Nix store headers.
      # Copy (not symlink) the pinned SDK into that tree so normal FFI confinement stays enabled.
      cc = pkgs.runCommand "blood-desktop-toolchain" {} ''
        mkdir -p "$out/bin" "$out/include" "$out/lib/clang"
        cp -RL ${pkgs.llvmPackages.clang-unwrapped.lib}/lib/clang/21 "$out/lib/clang/21"
        ${pkgs.lib.concatMapStringsSep "\n" (p: "cp -RL ${pkgs.lib.getDev p}/include/. \"$out/include/\"; chmod -R u+w \"$out/include\"") (libraries ++ [ pkgs.glibc pkgs.linuxHeaders ])}
        cp -RL ${wgpu}/include/. "$out/include/"
        cp -RL ${pkgs.dbus.lib}/lib/dbus-1.0/include/. "$out/include/dbus-1.0/"
        cp ${driver} "$out/bin/blood-desktop-cc"
        substituteInPlace "$out/bin/blood-desktop-cc" --replace-fail '@out@' "$out"
        chmod +x "$out/bin/blood-desktop-cc"
      '';
    in {
      devShells.x86_64-linux.default = pkgs.mkShell {
        packages = [ cc pkgs.pkg-config pkgs.python3 pkgs.zenity pkgs.xdg-utils pkgs.glib pkgs.systemd ];
        shellHook = ''
          export BLOOD_CC=${cc}/bin/blood-desktop-cc
          export LD_LIBRARY_PATH=${pkgs.lib.makeLibraryPath [ pkgs.vulkan-loader pkgs.stdenv.cc.cc.lib ]}''${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}
          export FONTCONFIG_FILE=${pkgs.fontconfig.out}/etc/fonts/fonts.conf
          export NANOSYNC_DESKTOP_SOFTWARE_ICD=${pkgs.mesa}/share/vulkan/icd.d/lvp_icd.x86_64.json
        '';
      };
    };
}
