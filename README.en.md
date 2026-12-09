# Node.js CI/CD with GitHub Actions and DigitalOcean

## 1. Overview

This project demonstrates an automated pipeline for building, testing, and deploying a Node.js application to a DigitalOcean Droplet using GitHub Actions, GitHub Container Registry (GHCR), Docker, and Docker Compose.

```text
Push code to master
        |
        v
CI: Install -> Lint -> Test -> Build
        |
        v
Publish: Push Docker Image to GHCR
        |
        v
Deploy: SSH into DigitalOcean Droplet
        |
        v
Docker Compose Pull -> Up -> Health Check
```

## 2. Create a DigitalOcean Droplet

Follow the official documentation: [How to Create a Droplet](https://docs.digitalocean.com/products/droplets/how-to/create/).

Recommended configuration for this demo:

| Configuration | Value |
|---|---|
| Operating system | Ubuntu 24.04 LTS |
| CPU | 1 vCPU |
| RAM | 1 GB |
| Storage | 25 GB SSD |
| Region | Singapore |
| Authentication | SSH Key |
| Networking | Public IPv4 |

Generate an SSH key on your local machine if you do not already have one:

```bash
ssh-keygen -t ed25519 -C "digitalOcean-cicd" -f ~/.ssh/digitalOcean-cicd -N ""
```

Get the public key and add it to DigitalOcean when creating the Droplet:

```bash
cat ~/.ssh/digitalOcean-cicd.pub
```

## 3. Connect to the Droplet via SSH

Run on your local machine:

```bash
ssh -i ~/.ssh/digitalOcean-cicd root@DROPLET_IP
```

Replace `DROPLET_IP` with your Droplet's public IPv4 address. Ensure the firewall allows SSH connections from the GitHub Actions runner on port 22. Use SSH key authentication only; do not enable password authentication for root.

## 4. Install Docker and Docker Compose

Run the following commands on the Droplet.

Update Ubuntu packages:

```bash
apt update && apt upgrade -y
```

Install Docker, Docker Compose V2, and curl:

```bash
apt install -y docker.io docker-compose-v2 curl
```

Start Docker and enable it on boot:

```bash
systemctl enable --now docker
```

Verify the installation:

```bash
docker --version
docker compose version
docker ps
```

## 5. Configure Docker Compose

On the Droplet, create the project directory and configuration file:

```bash
mkdir -p ~/nodejs-cicd-demo
cd ~/nodejs-cicd-demo
nano docker-compose.yml
```

Add the following configuration to `docker-compose.yml`:

```yaml
services:
  app:
    image: ghcr.io/luudatphat/nodejs-cicd-demo:${IMAGE_TAG}
    container_name: nodejs-cicd-demo
    restart: unless-stopped
    ports:
      - "127.0.0.1:3000:3000"
```

Verify the file:

```bash
cat docker-compose.yml
```

There is no need to clone the source code, install Node.js, or build the image on the Droplet. GitHub Actions builds and publishes the image to GHCR, then supplies `IMAGE_TAG` (the commit SHA) during deployment.

If using a different repository, update the image address to match the `publish` job.

## 6. Configure GitHub Environment Secrets

Go to **Repository → Settings → Environments**, create an environment named `CI/CD Nodejs`, and add the following four environment secrets:

| Secret | Value |
|---|---|
| `DROPLET_HOST` | Droplet public IPv4 address |
| `SSH_USER` | `root` |
| `SSH_PRIVATE_KEY` | SSH private key contents |
| `SSH_FINGERPRINT` | SSH server host key fingerprint |

On your local Mac, copy the private key to enter it in `SSH_PRIVATE_KEY`:

```bash
pbcopy < ~/.ssh/digitalOcean-cicd
```

On the Droplet, obtain the ECDSA fingerprint through a trusted SSH session:

```bash
ssh-keygen -lf /etc/ssh/ssh_host_ecdsa_key.pub
```

Copy only the `SHA256:...` value into `SSH_FINGERPRINT`. ECDSA is the host key that worked in this demo; if another server uses a different host key, verify its corresponding fingerprint. Do not disable fingerprint verification to bypass errors.

The `deploy` job must reference the configured environment:

```yaml
environment: "CI/CD Nodejs"
```

`GITHUB_TOKEN` is automatically provided by GitHub Actions and does not need to be created manually. The `publish` job still requires `packages: write` permission to push the image to GHCR.

Ensure the GHCR package visibility is set to **Public** so the Droplet can pull the image without logging in to GHCR.

## 7. Run the CI/CD Pipeline

The workflow is located at `.github/workflows/ci.yaml` (or `.github/workflows/ci.yml` if the repository uses the `.yml` extension).

On your local machine, commit and push the changes:

```bash
git add .
git commit -m "Deploy application to DigitalOcean"
git push origin master
```

Open the [GitHub Actions](https://github.com/luudatphat/nodejs-cicd-demo/actions) tab to monitor the pipeline.

Expected results:

- `ci`: Success
- `publish`: Success
- `deploy`: Success

The `deploy` job uses `appleboy/ssh-action` to connect to the Droplet, pull the image, update the container, and check the API. The health check retries until the application is ready or the retry limit is reached:

```bash
curl -fsS --retry 10 --retry-all-errors --retry-delay 2 --max-time 5 http://127.0.0.1:3000/health
```

After the health check succeeds, the workflow saves `IMAGE_TAG` to the `.env` file on the Droplet.

## 8. Verify the Deployment

Connect to the Droplet:

```bash
ssh -i ~/.ssh/digitalOcean-cicd root@DROPLET_IP
```

Check the running container:

```bash
docker ps
cd ~/nodejs-cicd-demo
docker compose ps
```

Test the API:

```bash
curl http://127.0.0.1:3000/health
```

Expected response:

```json
{"status":"ok"}
```

Whenever new code is pushed to `master`, the application is automatically built, published, and deployed. No manual SSH deployment is required.

## 9. Notes

- This demo uses the `root` user and a dedicated SSH key. Direct root access is not recommended for production deployments.
- Never commit or share the private key. Remove the secret containing the key when it is no longer needed.
- The API is currently accessible only through localhost on the Droplet. Nginx, a domain, HTTPS, and automatic rollback are not configured yet.
- Destroy the Droplet after completing the practice to avoid ongoing server charges.

## References

- [DigitalOcean Droplets](https://docs.digitalocean.com/products/droplets/how-to/create/)
- [GitHub Actions](https://docs.github.com/en/actions)
- [Docker Compose](https://docs.docker.com/compose/)
- [Appleboy SSH Action](https://github.com/appleboy/ssh-action)
