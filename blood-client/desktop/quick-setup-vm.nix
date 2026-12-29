# Owned, networkless GUI + real user-manager proof; never invokes a host manager.
{ archive, adm, runtimePaths }:
let
  nixpkgs = (builtins.getFlake (toString ./.)).inputs.nixpkgs;
  pkgs = nixpkgs.legacyPackages.x86_64-linux;
  # An opaque tarball does not carry Nix reference context into its derivation.
  installed = pkgs.runCommand "nanosync-installed-desktop-verification" {
    buildInputs = map builtins.storePath runtimePaths;
  } ''
    mkdir -p $out
    tar -xzf ${builtins.path { path = archive; name = "desktop-preview.tar.gz"; }} -C $out
  '';
  admRuntime = builtins.storePath adm;
  machine = import (nixpkgs + "/nixos") {
    system = "x86_64-linux";
    configuration = { lib, pkgs, ... }: {
      imports = [ (nixpkgs + "/nixos/modules/virtualisation/qemu-vm.nix") ];
      system.stateVersion = "26.05";
      networking.hostName = "nanosync-quick-setup-test";
      networking.useDHCP = false;
      services.getty.autologinUser = lib.mkForce null;
      systemd.services."serial-getty@ttyS0".enable = false;
      services.openssh.enable = false;
      nix.enable = false;
      documentation.enable = false;
      systemd.coredump.enable = false;
      environment.etc."nanosync-quick-setup-verification".text = "disposable-gui-user-manager\n";
      environment.systemPackages = [ pkgs.python3 pkgs.glib pkgs.file ];
      users.users.verifier = { isNormalUser = true; uid = 1000; };
      virtualisation = {
        memorySize = 3072;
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
      systemd.services.quick-setup-verification = {
        wantedBy = [ "multi-user.target" ];
        requires = [ "user@1000.service" ];
        after = [ "user@1000.service" ];
        path = [ pkgs.systemd pkgs.coreutils pkgs.glib pkgs.bash ];
        environment = {
          HOME = "/home/verifier";
          XDG_CONFIG_HOME = "/home/verifier/.config";
          XDG_RUNTIME_DIR = "/run/user/1000";
          DBUS_SESSION_BUS_ADDRESS = "unix:path=/run/user/1000/bus";
          VK_DRIVER_FILES = "${pkgs.mesa}/share/vulkan/icd.d/lvp_icd.x86_64.json";
        };
        serviceConfig = {
          Type = "oneshot";
          User = "verifier";
          ExecStart = "${pkgs.python3}/bin/python3 -I -u ${./quick-setup-vm.py} ${installed} ${admRuntime}/bin/adm";
          ExecStopPost = "+${pkgs.systemd}/bin/systemctl --force --force poweroff";
          StandardInput = "tty-force";
          StandardOutput = "tty";
          StandardError = "tty";
          TTYPath = "/dev/ttyS0";
          TTYReset = true;
          TimeoutStartSec = "infinity";
        };
      };
    };
  };
in machine.config.system.build.vm
