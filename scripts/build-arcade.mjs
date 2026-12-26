// Standalone publisher review. No public/ assets, profile, tracking or camera.
import {build} from "vite";
await build({configFile:false,root:"arcade",publicDir:false,
  build:{outDir:process.argv[2]||"dist",assetsInlineLimit:0}});
