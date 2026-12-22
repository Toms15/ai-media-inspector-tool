# The core takes bytes, uses no Node API, and never depends on an image-metadata or C2PA library

Status: accepted (grilling of 2026-12-16)

The same detection code must run in Node, for the CLI, and in the browser, for the web page. So `packages/core` works on bytes (`Uint8Array`, `Blob`) and returns a Detection result; it calls no Node API, and decompression uses the web standard `DecompressionStream`. File access, the terminal and the page belong to the packages around it.

Small generic dependencies are allowed in the core, such as a SAX XML parser that resolves no external entities. Libraries that read image metadata or C2PA are not, although they would save most of the work: the detector is our own code under the clean room rule, and its behaviour is fixed by the plugin's rules and corpus (plugin ADR 0014), not by a library's.

An optional outside component may still verify a signature, as `c2patool` does in the plugin. It never reads Signals.
