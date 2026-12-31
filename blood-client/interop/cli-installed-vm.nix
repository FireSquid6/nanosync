# CLI-only, owned networkless guest; no host shares or host manager calls.
{ first, second, runtimePaths, closureManifest }:
let
  nixpkgs = (builtins.getFlake (toString ../.)).inputs.nixpkgs;
  pkgs = nixpkgs.legacyPackages.x86_64-linux;
  payload = pkgs.runCommand "nanosync-cli-installed-verification" {
    buildInputs = map builtins.storePath runtimePaths;
  } ''
    mkdir -p $out/build $out/blood-client/interop
    cp ${../../build/install.sh} $out/build/install.sh
    cp ${./cli-install.py} $out/blood-client/interop/cli-install.py
    cp ${./cli-help.json} $out/blood-client/interop/cli-help.json
    cp ${builtins.path { path = first; name = "nanosync-dev"; }} $out/first
    cp ${builtins.path { path = second; name = "nanosync-release"; }} $out/second
    cp ${builtins.path { path = closureManifest; name = "cli-closure.json"; }} $out/closure.json
  '';
  machine = import (nixpkgs + "/nixos") {
    system = "x86_64-linux";
    configuration = { lib, pkgs, ... }: {
      imports = [ (nixpkgs + "/nixos/modules/virtualisation/qemu-vm.nix") ];
      system.stateVersion = "26.05";
      networking.hostName = "nanosync-cli-installed-test";
      networking.useDHCP = false;
      services.getty.autologinUser = lib.mkForce null;
      systemd.services."serial-getty@ttyS0".enable = false;
      services.openssh.enable = false;
      nix.enable = false;
      documentation.enable = false;
      systemd.coredump.enable = false;
      environment.etc."nanosync-cli-installed-verification".text = "owned-networkless-guest\n";
      users.users.verifier = { isNormalUser = true; uid = 1000; };
      virtualisation = {
        memorySize = 2048;
        cores = 2;
        graphics = false;
        diskImage = null;
        useNixStoreImage = true;
        mountHostNixStore = false;
        useHostCerts = false;
        sharedDirectories = lib.mkForce {};
        qemu.networkingOptions = lib.mkForce [ "-nic none" ];
        qemu.forceAccel = false;
      };
      systemd.services.cli-installed-verification = {
        wantedBy = [ "multi-user.target" ];
        path = [ pkgs.coreutils pkgs.bash pkgs.diffutils ];
        environment.HOME = "/home/verifier";
        serviceConfig = {
          Type = "oneshot";
          User = "verifier";
          ExecStart = "${pkgs.python3}/bin/python3 -I -u ${./cli-installed-vm.py} ${payload} ${pkgs.glibc.bin}/bin/ldd";
          ExecStopPost = "+${pkgs.systemd}/bin/systemctl --force --force poweroff";
          StandardOutput = "tty";
          StandardError = "tty";
          TTYPath = "/dev/ttyS0";
          TimeoutStartSec = 300;
        };
      };
    };
  };
in machine.config.system.build.vm
