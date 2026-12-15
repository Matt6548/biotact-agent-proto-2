// Imported exclusively by the temporary measurement build.
import { PoseTracker } from "../../src/vision/pose-tracker.js";
import { VerifiedFrameTracker } from "../bosh-v44-frame-source/verified-tracker.mjs";

import {readCode} from "./marker.mjs";

export function trackerForLab(options) {
  const qa=globalThis.qa;
  if (!qa || !["original","callback","wake"].includes(qa.arm)) throw Error("Missing test mode");
  const supported=typeof VideoFrame==="function" &&
    typeof options.video.requestVideoFrameCallback==="function";
  qa.verified=qa.arm!=="original" && supported;
  const tracker=qa.verified ? new VerifiedFrameTracker({
    ...options, wakeOnResult: qa.arm==="wake",
    inspectFrame: qa.marked ? readCode : null,
    onCapture: row => qa.captures.push(row)
  }) : new PoseTracker(options);
  const stop=tracker.stop.bind(tracker);
  tracker.stop=()=>{
    if(tracker.running) {
      // A bitmap still in preparation is not an outstanding post.
      qa.terminating=qa.verified ? Number(tracker.frameBusy && !tracker.snapshot) : qa.pending;
      qa.receiptsAtStop=qa.results.length;
    }
    stop();
  };
  return tracker;
}
