const { readFileSync } = require("node:fs");
const yaml = require("js-yaml");

const NAME = "OpenBotDev";
const GREEN_ICON = "build/logo-colors/icon-green-macos-safe-area.png";

const config = yaml.load(readFileSync("electron-builder.yml", "utf8"));
const extendInfo = { ...config.mac.extendInfo };
delete extendInfo.CFBundleIconName;
delete extendInfo.ElectronTeamID;
delete extendInfo.NSUserActivityTypes;
delete config.protocols;

module.exports = {
  ...config,
  appId: "app.openbot.desktop.openbotdev",
  productName: NAME,
  extraMetadata: { ...config.extraMetadata, productName: NAME },
  publish: null,
  directories: { ...config.directories, output: "dist/openbotdev" },
  mac: {
    ...config.mac,
    identity: "-",
    hardenedRuntime: false,
    notarize: false,
    icon: GREEN_ICON,
    entitlements: "build/openbotdev/entitlements.plist",
    extendInfo,
    extraResources: config.mac.extraResources
      .filter((resource) => resource.to !== "Assets.car")
      .map((resource) =>
        resource.to === "icons/icon-production-macos-safe-area.png" ? { ...resource, from: GREEN_ICON } : resource,
      ),
  },
};
