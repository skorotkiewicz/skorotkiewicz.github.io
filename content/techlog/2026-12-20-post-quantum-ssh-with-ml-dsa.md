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

These two lines can appear in the same SSH connection:

```text
debug1: kex: algorithm: mlkem768x25519-sha256
debug1: kex: host key algorithm: ssh-ed25519
```

The first line says the session used hybrid post-quantum **key exchange**. The second says the server still proved its identity with a classical Ed25519 key.

OpenSSH 10.6 adds `ssh-mldsa44-ed25519` for **authentication**. It requires two valid signatures, one from ML-DSA-44 and one from Ed25519. We’ll use it in both directions: your computer will verify the server, and the server will verify you.

The goal is a new shortcut, `ssh lab-pq`, that requires all three checks to use hybrid algorithms. Your usual login stays available while you test.

### 1. Start with a working login

This example assumes a Linux server on port 22 whose host key you already trust in `~/.ssh/known_hosts`. Replace `alice` and `box.example.com` with your username and hostname.

Open two terminals. In the first, connect as usual and check the server version:

```bash
ssh alice@box.example.com
sudo sshd -V
```

**Keep this session open.** In the second terminal, check your local client:

```bash
ssh -V
```

Both should report OpenSSH 10.6 or later. From here on, **server** means the first terminal and **client** means the second.

### 2. Client: give the server your new public key

Generate a login key. Accept the default path and choose a passphrase. If the file already exists, don’t overwrite it.

```bash
ssh-keygen -t mldsa44-ed25519
```

Install the public half using your existing login:

```bash
ssh-copy-id -i ~/.ssh/id_mldsa44_ed25519.pub alice@box.example.com
```

If `ssh-copy-id` isn’t available, append the contents of the `.pub` file to `~/.ssh/authorized_keys` on the server. Keep the private key on your computer.

### 3. Server: enable the hybrid host key

Generate any missing default host keys. This leaves existing keys intact.

```bash
sudo ssh-keygen -A
```

OpenSSH 10.6 loads the hybrid host key by default. **Only if** `/etc/ssh/sshd_config` explicitly lists `HostKey` files, add this line alongside them:

```text
HostKey /etc/ssh/ssh_host_mldsa44_ed25519_key
```

Check the configuration and reload the service. On Debian and Ubuntu, use `reload ssh` instead of `reload sshd`.

```bash
sudo sshd -t && sudo systemctl reload sshd
```

Print the server’s new fingerprint and leave it visible:

```bash
ssh-keygen -lf /etc/ssh/ssh_host_mldsa44_ed25519_key.pub
```

### 4. Client: learn the new host key over the trusted connection

You don’t need to delete the old host key. OpenSSH’s [UpdateHostKeys](https://man.openbsd.org/ssh_config#UpdateHostKeys) lets a trusted server prove it holds additional host keys.

```bash
ssh -S none -o StrictHostKeyChecking=yes -o UpdateHostKeys=yes \
  alice@box.example.com true
ssh-keygen -F box.example.com -l
```

`-S none` forces a fresh connection. `true` exits as soon as the login succeeds.

Find the `MLDSA44-ED25519` entry and compare its `SHA256:` fingerprint with the one in the server terminal. **If it’s missing or doesn’t match, stop.** Check that the server loaded the new key and that you used the same hostname in both terminals.

### 5. Client: require hybrid SSH for one alias

Put this block above any `Host *` block in `~/.ssh/config`:

```text
Host lab-pq
  HostName box.example.com
  User alice
  IdentityFile ~/.ssh/id_mldsa44_ed25519
  IdentitiesOnly yes
  StrictHostKeyChecking yes
  PreferredAuthentications publickey
  KexAlgorithms mlkem768x25519-sha256
  HostKeyAlgorithms ssh-mldsa44-ed25519
  PubkeyAcceptedAlgorithms ssh-mldsa44-ed25519
```

The last three lines restrict key exchange, server authentication and user authentication, respectively. There’s no `^` prefix: if a required algorithm is unavailable, `lab-pq` fails instead of falling back. This policy applies only to the alias.

### 6. Client: verify the login

```bash
ssh -v -S none lab-pq true
```

Look for these four lines:

```text
debug1: kex: algorithm: mlkem768x25519-sha256
debug1: kex: host key algorithm: ssh-mldsa44-ed25519
debug1: Server accepts key: ... MLDSA44-ED25519 ...
Authenticated to box.example.com ... using "publickey".
```

Compare the second line with the one at the top of this post. The server now uses the hybrid host key. The last two lines confirm that it accepted your hybrid login key and authentication succeeded.

You can now close the original session. Next time, just run `ssh lab-pq`.
