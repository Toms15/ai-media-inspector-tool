import { RULES_VERSION } from '@ai-media-inspector/core';

const status = document.querySelector('#status');

if (status) {
  status.textContent = `This page cannot scan images yet (Rules version ${RULES_VERSION}).`;
}
