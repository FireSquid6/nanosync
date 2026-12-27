{ lib, stdenv, fetchurl, bun, bun2nix, autoPatchelfHook, webkitgtk_4_1
, libayatana-appindicator, gtk3, makeWrapper, xdg-utils }:
let
  core = fetchurl {
    url = "https://github.com/blackboardsh/electrobun/releases/download/v2.0.8/electrobun-core-linux-x64.tar.gz";
    sha256 = "0bc2f96c92f7018fb60159317300d598620857d8f214616368147c5fb010f1d5";
  };
in stdenv.mkDerivation {
  pname = "nanosync-desktop-companion";
  version = "0.1.0-unstable";
  src = ../..;
  nativeBuildInputs = [ bun2nix.hook autoPatchelfHook makeWrapper ];
  buildInputs = [ webkitgtk_4_1 libayatana-appindicator gtk3 stdenv.cc.cc.lib ];
  bunDeps = bun2nix.fetchBunDeps { bunNix = ./bun.nix; };
  bunInstallFlags = "--frozen-lockfile --offline --linker=hoisted";
  dontRunLifecycleScripts = true;
  dontUseBunCheck = true;
  dontAutoPatchelf = true;
  dontStrip = true;
  buildPhase = ''
    runHook preBuild
    mkdir -p "$TMPDIR/kit"
    tar -xzf ${core} -C "$TMPDIR/kit"
    ${bun}/bin/bun build/desktop-bundle.ts "$TMPDIR/kit" ${bun}/bin/bun dist/desktop-bundle
    runHook postBuild
  '';
  installPhase = ''
    runHook preInstall
    mkdir -p "$out/bundle"
    cp -R dist/desktop-bundle/. "$out/bundle/"
    chmod -R u+w "$out/bundle/bin"
    autoPatchelf "$out/bundle/bin"
    rpath="$(patchelf --print-rpath "$out/bundle/bin/libNativeWrapper.so")"
    patchelf --set-rpath "''${rpath//$out\/bundle\/bin/\$ORIGIN}" "$out/bundle/bin/libNativeWrapper.so"
    makeWrapper "$out/bundle/bin/launcher" "$out/nanosync-desktop" \
      --prefix PATH : ${lib.makeBinPath [ xdg-utils ]} \
      --prefix XDG_DATA_DIRS : "${gtk3}/share:${webkitgtk_4_1}/share"
    runHook postInstall
  '';
  meta = {
    description = "Optional Electrobun companion for the nanosync daemon";
    platforms = [ "x86_64-linux" ];
  };
}
