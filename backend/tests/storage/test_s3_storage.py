import httpx
import pytest

from app.storage import BlobNotFoundError, S3BlobStorage

pytestmark = pytest.mark.docker


@pytest.fixture
def storage(s3_emulator: dict[str, str]) -> S3BlobStorage:
    s = S3BlobStorage(
        endpoint_url=s3_emulator["endpoint"],
        access_key=s3_emulator["access_key"],
        secret_key=s3_emulator["secret_key"],
        bucket="test-bucket",
        region="ap-northeast-1",
    )
    s.ensure_bucket()
    return s


def test_put_then_get_roundtrip(storage: S3BlobStorage) -> None:
    storage.put("labels/1.pdf", b"%PDF-1", "application/pdf")
    assert storage.get("labels/1.pdf") == b"%PDF-1"


def test_get_missing_key_raises(storage: S3BlobStorage) -> None:
    with pytest.raises(BlobNotFoundError):
        storage.get("nope")


def test_presigned_download_url_serves_the_blob(storage: S3BlobStorage) -> None:
    storage.put("pod/2.jpg", b"jpg", "image/jpeg")
    url = storage.presign_download("pod/2.jpg", expires_in=60)
    assert httpx.get(url).content == b"jpg"


def test_presigned_upload_url_accepts_put(storage: S3BlobStorage) -> None:
    url = storage.presign_upload("pod/3.jpg", content_type="image/jpeg", expires_in=60)
    assert httpx.put(url, content=b"x", headers={"Content-Type": "image/jpeg"}).status_code == 200
    assert storage.get("pod/3.jpg") == b"x"


def test_delete_removes_blob(storage: S3BlobStorage) -> None:
    storage.put("tmp/4", b"x", "text/plain")
    storage.delete("tmp/4")
    with pytest.raises(BlobNotFoundError):
        storage.get("tmp/4")
