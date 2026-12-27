// Standalone publisher review. No public/ assets, profile, tracking or camera.
import {build} from "vite";
await build({configFile:false,mode:"publisher",base:"./",root:"arcade",publicDir:false,
  build:{modulePreload:false,outDir:process.argv[2]||"dist",assetsInlineLimit:0}});
