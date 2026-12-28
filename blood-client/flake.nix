{
  description = "Nanosync Blood core development";
  inputs.nixpkgs.url = "github:NixOS/nixpkgs/c59305bab2065cfecc4944690d9eedbb56f3a9fa";
  inputs.quickjs-regexp = {
    url = "github:quickjs-ng/quickjs/f7a7f0748a4a9fa05e6efc3a2c9e5c6eaefaba7a";
    flake = false;
  };
  outputs = { nixpkgs, quickjs-regexp, ... }:
    let
      systems = [ "x86_64-linux" "aarch64-linux" "x86_64-darwin" "aarch64-darwin" ];
    in {
      devShells = nixpkgs.lib.genAttrs systems (system:
        let
          pkgs = nixpkgs.legacyPackages.${system};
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
        in {
          default = pkgs.mkShell {
            packages = [ pkgs.clang (pkgs.python3.withPackages (python: [ python.numpy ])) ];
            buildInputs = [ pkgs.libunistring pkgs.openssl pkgs.sqlite pkgs.curl pkgs.llhttp regexp ];
            shellHook = ''
              export BLOOD_CC=${pkgs.clang}/bin/clang
              export CPATH=${pkgs.libunistring.dev}/include:${pkgs.openssl.dev}/include:${pkgs.sqlite.dev}/include:${pkgs.curl.dev}/include:${pkgs.lib.getDev pkgs.llhttp}/include:${regexp}/include''${CPATH:+:$CPATH}
              export LIBRARY_PATH=${pkgs.libunistring}/lib:${pkgs.lib.getLib pkgs.openssl}/lib:${pkgs.lib.getLib pkgs.sqlite}/lib:${pkgs.lib.getLib pkgs.curl}/lib:${pkgs.lib.getLib pkgs.llhttp}/lib:${regexp}/lib''${LIBRARY_PATH:+:$LIBRARY_PATH}
            '';
          };
        });
    };
}
