# CI/CD Node.js với GitHub Actions và DigitalOcean

## 1. Tổng quan

Dự án minh họa quy trình tự động build, kiểm thử và triển khai ứng dụng Node.js lên DigitalOcean Droplet bằng GitHub Actions, GitHub Container Registry (GHCR), Docker và Docker Compose.

```text
Push code lên master
        |
        v
CI: Install -> Lint -> Test -> Build
        |
        v
Publish: Push Docker Image lên GHCR
        |
        v
Deploy: SSH vào DigitalOcean Droplet
        |
        v
Docker Compose Pull -> Up -> Health Check
```

## 2. Tạo DigitalOcean Droplet

Tham khảo tài liệu chính thức: [How to Create a Droplet](https://docs.digitalocean.com/products/droplets/how-to/create/).

Cấu hình đề xuất cho dự án demo:

| Cấu hình | Giá trị |
|---|---|
| Hệ điều hành | Ubuntu 24.04 LTS |
| CPU | 1 vCPU |
| RAM | 1 GB |
| Ổ cứng | 25 GB SSD |
| Region | Singapore |
| Xác thực | SSH Key |
| Networking | Public IPv4 |

Tạo SSH Key trên máy local (nếu chưa có):

```bash
ssh-keygen -t ed25519 -C "digitalOcean-cicd" -f ~/.ssh/digitalOcean-cicd -N ""
```

Lấy Public Key và thêm vào DigitalOcean khi tạo Droplet:

```bash
cat ~/.ssh/digitalOcean-cicd.pub
```

## 3. Kết nối SSH vào Droplet

Chạy trên máy local:

```bash
ssh -i ~/.ssh/digitalOcean-cicd root@DROPLET_IP
```

Thay `DROPLET_IP` bằng Public IPv4 của Droplet. Đảm bảo Firewall cho phép GitHub Actions Runner kết nối SSH qua port 22. Chỉ sử dụng xác thực bằng SSH Key, không bật đăng nhập bằng mật khẩu cho root.

## 4. Cài đặt Docker và Docker Compose

Chạy lần lượt các lệnh sau trên Droplet:

Cập nhật Ubuntu:

```bash
apt update && apt upgrade -y
```

Cài Docker, Docker Compose V2 và curl:

```bash
apt install -y docker.io docker-compose-v2 curl
```

Khởi động Docker và cho phép tự khởi động khi server restart:

```bash
systemctl enable --now docker
```

Kiểm tra cài đặt:

```bash
docker --version
docker compose version
docker ps
```

## 5. Cấu hình Docker Compose

Trên Droplet, tạo thư mục và file cấu hình:

```bash
mkdir -p ~/nodejs-cicd-demo
cd ~/nodejs-cicd-demo
nano docker-compose.yml
```

Nội dung `docker-compose.yml`:

```yaml
services:
  app:
    image: ghcr.io/luudatphat/nodejs-cicd-demo:${IMAGE_TAG}
    container_name: nodejs-cicd-demo
    restart: unless-stopped
    ports:
      - "127.0.0.1:3000:3000"
```

Kiểm tra file:

```bash
cat docker-compose.yml
```

Không cần clone source code, cài Node.js hoặc build Image trên Droplet. GitHub Actions sẽ build và publish Image lên GHCR, sau đó truyền `IMAGE_TAG` (commit SHA) khi deploy.

Nếu sử dụng repository khác, hãy thay địa chỉ Image cho phù hợp với job `publish`.

## 6. Cấu hình GitHub Environment Secrets

Vào **Repository → Settings → Environments**, tạo Environment tên `CI/CD Nodejs` và thêm bốn Environment secrets:

| Secret | Giá trị |
|---|---|
| `DROPLET_HOST` | Public IPv4 của Droplet |
| `SSH_USER` | `root` |
| `SSH_PRIVATE_KEY` | Nội dung SSH Private Key |
| `SSH_FINGERPRINT` | Fingerprint của SSH host key |

Trên máy Mac, copy Private Key để nhập vào Secret `SSH_PRIVATE_KEY`:

```bash
pbcopy < ~/.ssh/digitalOcean-cicd
```

Trên Droplet, lấy fingerprint ECDSA qua phiên SSH đã xác minh:

```bash
ssh-keygen -lf /etc/ssh/ssh_host_ecdsa_key.pub
```

Chỉ copy phần `SHA256:...` vào `SSH_FINGERPRINT`. ECDSA là host key đã hoạt động trong dự án demo này; nếu server khác dùng host key khác, hãy xác minh fingerprint tương ứng. Không tắt kiểm tra fingerprint để bỏ qua lỗi.

Trong job `deploy` của workflow, phải khai báo đúng Environment:

```yaml
environment: "CI/CD Nodejs"
```

`GITHUB_TOKEN` do GitHub Actions tự động cung cấp, không cần tạo thủ công. Job `publish` vẫn cần quyền `packages: write` để push Image lên GHCR.

Đảm bảo GHCR Package được đặt là **Public** để Droplet có thể pull Image mà không cần đăng nhập GHCR.

## 7. Chạy CI/CD

Workflow nằm tại `.github/workflows/ci.yaml` (hoặc `.github/workflows/ci.yml` nếu repository dùng đuôi `.yml`).

Trên máy local, commit và push code:

```bash
git add .
git commit -m "Deploy application to DigitalOcean"
git push origin master
```

Vào tab [GitHub Actions](https://github.com/luudatphat/nodejs-cicd-demo/actions) để kiểm tra kết quả.

Kết quả mong đợi:

- `ci`: Success
- `publish`: Success
- `deploy`: Success

Job `deploy` sử dụng `appleboy/ssh-action` để SSH vào Droplet, pull Image, cập nhật Container và kiểm tra API. Health Check có cơ chế retry để chờ ứng dụng sẵn sàng:

```bash
curl -fsS --retry 10 --retry-all-errors --retry-delay 2 --max-time 5 http://127.0.0.1:3000/health
```

Sau khi Health Check thành công, workflow lưu `IMAGE_TAG` vào file `.env` trên Droplet.

## 8. Kiểm tra kết quả triển khai

SSH vào Droplet:

```bash
ssh -i ~/.ssh/digitalOcean-cicd root@DROPLET_IP
```

Kiểm tra Container đang chạy:

```bash
docker ps
cd ~/nodejs-cicd-demo
docker compose ps
```

Kiểm tra API:

```bash
curl http://127.0.0.1:3000/health
```

Kết quả mong đợi:

```json
{"status":"ok"}
```

Khi push code mới lên `master`, ứng dụng sẽ tự động được build, publish và deploy. Không cần SSH vào Droplet để cập nhật thủ công.

## 9. Lưu ý

- Sử dụng `root` và SSH Key riêng cho Droplet demo; không khuyến khích dùng root trực tiếp cho production.
- Không commit hoặc chia sẻ Private Key. Xóa Secret chứa key khi không còn sử dụng.
- API hiện chỉ truy cập được qua localhost trên Droplet. Chưa cấu hình Nginx, domain, HTTPS hoặc rollback tự động.
- Destroy Droplet khi hoàn thành thực hành để tránh phát sinh chi phí máy chủ.

## Tài liệu tham khảo

- [DigitalOcean Droplets](https://docs.digitalocean.com/products/droplets/how-to/create/)
- [GitHub Actions](https://docs.github.com/en/actions)
- [Docker Compose](https://docs.docker.com/compose/)
- [Appleboy SSH Action](https://github.com/appleboy/ssh-action)
