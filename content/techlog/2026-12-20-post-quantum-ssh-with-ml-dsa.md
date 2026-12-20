---
title: "Post-Quantum SSH with ML-DSA"
date: 2026-12-20T10:15:55+01:00
year: "2026"
month: "2026/12"
# categories:
#   - Posts
tags:
  - linux
  - openssh
  - mldsa44
  - ed25519
slug: post-quantum-ssh-with-ml-dsa
draft: false
---

**Why:** Classical SSH keys (RSA, ECDSA, Ed25519) could be broken by a future quantum computer. `ssh-mldsa44-ed25519` is a hybrid of ML-DSA and Ed25519, so an attacker has to break both.

#### Requirements
- OpenSSH 10.6 or later on both client and server (check with `ssh -V`).
- macOS: the built-in OpenSSH is too old, so use `brew install openssh`.
- Keep a second session open on the server while testing, so you can't lock yourself out.

#### 1. Client: generate a user key
```bash
ssh-keygen -t mldsa44-ed25519 -C "you@example.com"
```
The default file is `~/.ssh/id_mldsa44_ed25519`.

#### 2. Server: authorize the key
```bash
ssh-copy-id -i ~/.ssh/id_mldsa44_ed25519.pub user@server
```
Or append the `.pub` contents to `~/.ssh/authorized_keys`.

#### 3. Server: generate a post-quantum host key
```bash
sudo ssh-keygen -t mldsa44-ed25519 -f /etc/ssh/ssh_host_mldsa44_ed25519_key -N ""
```

#### 4. Server: configure `/etc/ssh/sshd_config`
```
HostKey /etc/ssh/ssh_host_mldsa44_ed25519_key
HostKeyAlgorithms ^ssh-mldsa44-ed25519
PubkeyAcceptedAlgorithms ^ssh-mldsa44-ed25519
KexAlgorithms ^mlkem768x25519-sha256
```
Then validate and reload:
```bash
sudo sshd -t && sudo systemctl reload sshd
```

#### 5. Client: trust the host key
```bash
ssh-keyscan -t ssh-mldsa44-ed25519 server | ssh-keygen -lf -
```
Compare the fingerprint with the one on the server. Run `ssh-keygen -lf /etc/ssh/ssh_host_mldsa44_ed25519_key.pub` there, and don't skip this check. If they match:
```bash
ssh-keyscan -t ssh-mldsa44-ed25519 server >> ~/.ssh/known_hosts
```

#### 6. Client: prefer post-quantum in `~/.ssh/config`
```
Host server
  IdentityFile ~/.ssh/id_mldsa44_ed25519
  HostKeyAlgorithms ^ssh-mldsa44-ed25519
  KexAlgorithms ^mlkem768x25519-sha256
```
- `^` moves the algorithm to the front and keeps the others as fallbacks.
- Put this block above any `Host *` block, since SSH uses the first value it finds.

#### 7. Verify
```bash
ssh -v user@server 2>&1 | grep -E 'kex: algorithm|host key algorithm|Offering'
```
Expected output:
```
kex: algorithm: mlkem768x25519-sha256
kex: host key algorithm: ssh-mldsa44-ed25519
Offering public key: ... MLDSA44-ED25519
```

A sensible setup is to use per-host blocks in `~/.ssh/config`, with the ML-DSA key for your own server and GitLab, and the old key for GitHub:

```
Host github.com
  IdentityFile ~/.ssh/id_ed25519
  IdentitiesOnly yes

Host myserver
  IdentityFile ~/.ssh/id_mldsa44_ed25519
  IdentitiesOnly yes
  HostKeyAlgorithms ^ssh-mldsa44-ed25519
  KexAlgorithms ^mlkem768x25519-sha256
```

#### Notes
- Key exchange (`mlkem768x25519-sha256`) is already the default in OpenSSH 10.0 and later.
- Once everything works, remove the classical keys from `authorized_keys` and `HostKey` to drop the fallbacks.
