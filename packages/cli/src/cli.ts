#!/usr/bin/env node
import { RULES_VERSION } from '@ai-media-inspector/core';

console.error(`aimi cannot scan images yet (Rules version ${RULES_VERSION}).`);
process.exitCode = 2;
