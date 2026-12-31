# Opt-in disposable two-login proof; no host shares or direct user-manager start.
{ binary, normalCli ? false, serviceRecovery ? false }:
assert serviceRecovery -> normalCli;
let
  nixpkgs = (builtins.getFlake (toString ../.)).inputs.nixpkgs;
  pkgs = nixpkgs.legacyPackages.x86_64-linux;
  daemon = pkgs.runCommand "nanosync-daemon-login-verification" {
    buildInputs = [ pkgs.llhttp pkgs.sqlite pkgs.curl pkgs.openssl pkgs.libunistring ];
  } ''
    mkdir -p $out/bin
    cp ${builtins.path { path = binary; name = "daemon-preview"; }} $out/bin/daemon-preview
  '';
  fixture = "${pkgs.python3}/bin/python3 -I -u ${./daemon-login-vm.py} ${daemon}/bin/daemon-preview ${./daemon-service-vm.py}";
  mode = pkgs.lib.optionalString normalCli " normal-cli"
    + pkgs.lib.optionalString serviceRecovery " service-recovery";
  machine = import (nixpkgs + "/nixos") {
    system = "x86_64-linux";
    configuration = { lib, pkgs, ... }: {
      imports = [ (nixpkgs + "/nixos/modules/virtualisation/qemu-vm.nix") ];
      system.stateVersion = "26.05";
      networking.hostName = "nanosync-login-test";
      networking.useDHCP = false;
      services.openssh.enable = false;
      nix.enable = false;
      documentation.enable = false;
      systemd.coredump.enable = false;
      environment.etc."nanosync-service-verification".text = "disposable-nanosync-service-vm\n";
      environment.etc."nanosync-login-verification".text = "disposable-pam-login\n";
      environment.systemPackages = [ pkgs.python3 ];
      users.users.verifier = {
        isNormalUser = true;
        uid = 1000;
        extraGroups = [ "systemd-journal" ];
      };
      services.getty.autologinUser = "verifier";
      systemd.services."getty@".unitConfig.ConditionPathExists = "/etc/nanosync-no-tty1-login";
      systemd.services."serial-getty@" = {
        unitConfig.ConditionPathExists = "/run/daemon-login-allowed";
        # A second PAM login must wait for the controller's observed logout barrier.
        serviceConfig.Restart = lib.mkForce "no";
      };
      environment.loginShellInit = ''
        if [ "$(id -u)" = 1000 ] && [ "$(tty)" = /dev/ttyS0 ]; then
          exec ${fixture} login${mode}
        fi
      '';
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
        qemu.forceAccel = false;
      };
      systemd.services.daemon-login-verification = {
        wantedBy = [ "multi-user.target" ];
        after = [ "systemd-logind.service" ];
        path = [ pkgs.systemd pkgs.coreutils ];
        serviceConfig = {
          Type = "oneshot";
          ExecStart = "${fixture} orchestrate${mode}";
          ExecStopPost = "+${pkgs.systemd}/bin/systemctl --force --force poweroff";
          StandardOutput = "journal+console";
          StandardError = "journal+console";
          TimeoutStartSec = "infinity";
        };
      };
    };
  };
in machine.config.system.build.vm
