{ binary }:
let
  nixpkgs = (builtins.getFlake (toString ../.)).inputs.nixpkgs;
  pkgs = nixpkgs.legacyPackages.x86_64-linux;
  daemon = pkgs.runCommand "nanosync-daemon-service-verification" {
    buildInputs = [ pkgs.llhttp pkgs.sqlite pkgs.curl pkgs.openssl pkgs.libunistring ];
  } ''
    mkdir -p $out/bin
    cp ${builtins.path { path = binary; name = "daemon-preview"; }} $out/bin/daemon-preview
  '';
  machine = import (nixpkgs + "/nixos") {
    system = "x86_64-linux";
    configuration = { lib, pkgs, ... }: {
      imports = [ (nixpkgs + "/nixos/modules/virtualisation/qemu-vm.nix") ];
      system.stateVersion = "26.05";
      networking.hostName = "nanosync-service-test";
      networking.useDHCP = false;
      services.getty.autologinUser = lib.mkForce null;
      services.openssh.enable = false;
      nix.enable = false;
      documentation.enable = false;
      systemd.coredump.enable = false;
      environment.etc."nanosync-service-verification".text = "disposable-nanosync-service-vm\n";
      users.users.verifier = {
        isNormalUser = true;
        uid = 1000;
        extraGroups = [ "systemd-journal" ];
      };
      virtualisation = {
        memorySize = 1536;
        cores = 2;
        graphics = false;
        diskImage = null;
        useNixStoreImage = true;
        mountHostNixStore = false;
        useHostCerts = false;
        sharedDirectories = lib.mkForce {};
        qemu.networkingOptions = lib.mkForce [ "-nic none" ];
        qemu.forceAccel = true;
      };
      systemd.services.daemon-service-verification = {
        wantedBy = [ "multi-user.target" ];
        requires = [ "user@1000.service" ];
        after = [ "user@1000.service" ];
        path = [ pkgs.systemd ];
        environment = {
          HOME = "/home/verifier";
          XDG_CONFIG_HOME = "/home/verifier/.config";
          XDG_RUNTIME_DIR = "/run/user/1000";
          DBUS_SESSION_BUS_ADDRESS = "unix:path=/run/user/1000/bus";
        };
        serviceConfig = {
          Type = "oneshot";
          User = "verifier";
          ExecStart = "${pkgs.python3}/bin/python3 -I -u ${./daemon-service-vm.py} ${daemon}/bin/daemon-preview";
          # Only disposable guest teardown; daemon stop has already been checked separately.
          ExecStopPost = "+${pkgs.systemd}/bin/systemctl --force --force poweroff";
          StandardOutput = "journal+console";
          StandardError = "journal+console";
          TimeoutStartSec = "infinity";
        };
      };
    };
  };
in machine.config.system.build.vm
