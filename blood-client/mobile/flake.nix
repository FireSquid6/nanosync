{
  description = "Pinned Blood Mobile native runtime source (not an SDK installer)";
  inputs.runtime = {
    url = "github:FireSquid6/blood-mobile/3a38d458aedd8ffe67a973c8a4335eb111914897";
    flake = false;
  };
  outputs = { runtime, ... }: {
    lib.runtimeSource = runtime;
  };
}
