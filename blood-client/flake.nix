{
  description = "Nanosync Blood core development";
  inputs.nixpkgs.url = "github:NixOS/nixpkgs/c59305bab2065cfecc4944690d9eedbb56f3a9fa";
  outputs = { nixpkgs, ... }:
    let
      systems = [ "x86_64-linux" "aarch64-linux" "x86_64-darwin" "aarch64-darwin" ];
    in {
      devShells = nixpkgs.lib.genAttrs systems (system:
        let pkgs = nixpkgs.legacyPackages.${system}; in {
          default = pkgs.mkShell {
            packages = [ pkgs.clang (pkgs.python3.withPackages (python: [ python.numpy ])) ];
            buildInputs = [ pkgs.libunistring pkgs.openssl pkgs.sqlite pkgs.curl pkgs.llhttp ];
            shellHook = ''
              export BLOOD_CC=${pkgs.clang}/bin/clang
              export CPATH=${pkgs.libunistring.dev}/include:${pkgs.openssl.dev}/include:${pkgs.sqlite.dev}/include:${pkgs.curl.dev}/include:${pkgs.lib.getDev pkgs.llhttp}/include''${CPATH:+:$CPATH}
              export LIBRARY_PATH=${pkgs.libunistring}/lib:${pkgs.lib.getLib pkgs.openssl}/lib:${pkgs.lib.getLib pkgs.sqlite}/lib:${pkgs.lib.getLib pkgs.curl}/lib:${pkgs.lib.getLib pkgs.llhttp}/lib''${LIBRARY_PATH:+:$LIBRARY_PATH}
            '';
          };
        });
    };
}
