# The command checks C2PA signatures with c2patool, a program each person installs

Status: accepted (decided with the owner on 2026-12-30, #11)

The tool looks for declarations of AI, and until now it said "not verified" of every C2PA signature. `imprinta scan --verify-signatures` starts `c2patool`, the program of the Content Authenticity Initiative, on each image with an embedded store. Without the option nothing changes: no outside program, no file written. ADR 0001 already allowed it: it is a Signature verifier, never reads Signals, and sets only the Signature state and the ingredient failure, through `applySignatureOutcome`.

The contract is the plugin's (its ADR 0005 as amended by 0015, and 0009): separate arguments and no shell, 10 s, 8 MiB of output, 65,536 items, our own settings with every fetch off, only the exit code and the codes of `validation_results.activeManifest`, never messages, and an ingredient-only failure kept apart. This ADR holds what the command adds.

**Why a signature is invalid.** `invalid` alone would sound like "tampered with", which an old and untouched file is not. With files made or altered for this, `c2patool` 0.29.1 gave these codes:

- *Changed*: `assertion.dataHash.mismatch`, `assertion.bmffHash.mismatch`, `assertion.boxesHash.mismatch` for the content, `assertion.hashedURI.mismatch` for a part of the Content Credentials. It wins over any other code, an expired certificate included. (The third was not seen in a file.)
- *Expired*: `signingCredential.expired` is the only failure, the hash of the content matches, and no `timeStamp.trusted`. `c2patool` still compares the signature when the certificate has expired, and adds `claimSignature.mismatch` when it does not match, so this reason never hides an altered claim. With a confirmed time stamp the same code means that the certificate was not valid at the time of signing, which is another problem. It also covers a certificate that is not valid yet, and nothing tells the two apart.
- *Another problem*: all the rest. A code we do not know never gives a milder reason than this.

**No trust list, so never "Valid".** A sound signature is `untrusted`, "Valid, issuer not verified", even if a version of `c2patool` says that it trusts the signer. The reasons against shipping a list are in ADR 0006. For the same reason a file with a sound time stamp can be `invalid` once its certificate expires: the text says that the date is not confirmed, not that there is none.

**Finding the program.** Only in the entries of `PATH` that are full paths, or where the person says. An empty or relative entry leads to the current folder, which may hold what somebody else sent with the images. On Windows only `c2patool.exe`: a `.bat` or `.cmd` needs a shell. It must answer `--version` as `c2patool` does, before anything is scanned or requested.

**Running it.** One at a time: a check takes about 10 ms, so 300 images take about 3 s more, and four at once would save 2 of them for a Report that is harder to keep in order. It runs in a process group of its own, killed whole at a limit, on Ctrl-C and when the command ends, so that a wrapper leaves nothing behind. What is left in the group when the program ends well goes too, in the very moment Node says that it ended: while the group has a member the system reuses its number for nobody, and later an empty group's number could be a stranger's. Nothing is stopped when a process already has that number. A file is named by its full path, which cannot pass for an option. It gets nothing of the person's environment, which could hold settings or addresses of trust lists.

**Temporary files.** One folder per Scan, made by `mkdtemp`: a name nobody can guess, open to its owner only. It holds the settings, so the package stays one file, and the image from the web being checked, deleted right after. It goes at the end, on Ctrl-C, SIGTERM and SIGHUP. Only a crash or a forced stop leaves it. Files of the person are never copied.

**Proof that our settings are read.** When `c2patool` does not find the settings file it uses its own, with the network, and says nothing. It happens when it cannot see our folder, as in a container. Versions before 0.26.6 do not read settings in JSON. So once per Scan, before any image is read or requested, it gets broken settings and must refuse them, then the good ones and must work. The two calls differ only in the content of the settings, and read a one-pixel signed image of ours, inside the code (about 20 ms in all). A program that was stopped, or crashed, has not refused anything. If it fails this, as those versions do, it is a usage error. Before and after each check the settings must also be there as we wrote them, or the signature is "not verified". A program that lies on purpose is beyond this: the person chose it.

**A file that changes.** Our reading and the check open the file one after the other. If its size, date or identity changed in the meantime, the outcome does not count, and the signature is "not verified".

## Consequences

- The command with this option and the web page can give a different status for the same file. The README says so.
- What `c2patool` does with a hostile file is up to it: we limit its time and output, not its memory.
- A check that fails does not stop the Scan. It is counted, and the exit code is 1, since nobody knows.

## Considered and rejected

- **Shipping `c2patool`, or downloading it:** some 25 MB for each system, to renew at each of its releases, for an option that few need.
- **The official SDK for Node:** a native library inside the command, against the clean room rule, and a dependency for everybody.
- **Looking for it by default:** the same command would give different statuses on two computers, and would start a program nobody asked for.
