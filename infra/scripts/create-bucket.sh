#!/bin/sh
# Creates the local S3 bucket. Run by the s3-init service in docker-compose; safe to run again.
for attempt in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20; do
  if aws --endpoint-url http://s3:9000 s3api head-bucket --bucket "$S3_BUCKET" 2>/dev/null; then
    echo "Bucket $S3_BUCKET exists."
    exit 0
  fi
  if aws --endpoint-url http://s3:9000 s3api create-bucket --bucket "$S3_BUCKET" >/dev/null 2>&1; then
    echo "Bucket $S3_BUCKET created."
    exit 0
  fi
  sleep 2
done
echo "Could not create bucket $S3_BUCKET."
exit 1
