import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { fromNodeProviderChain } from "@aws-sdk/credential-providers";

const s3 = () =>
  new S3Client({ region: process.env.BUCKET_REGION, credentials: fromNodeProviderChain() });
const target = (key: string) => ({ Bucket: process.env.BUCKET_NAME, Key: key });

export const photosEnabled = () => !!process.env.BUCKET_NAME;

export async function storePhoto(key: string, body: Buffer) {
  await s3().send(new PutObjectCommand({ ...target(key), Body: body, ContentType: "image/jpeg" }));
}

export async function readPhoto(key: string) {
  const object = await s3().send(new GetObjectCommand(target(key)));
  return object.Body!.transformToByteArray();
}

export async function removePhotos(keys: string[]) {
  for (const key of keys) await s3().send(new DeleteObjectCommand(target(key)));
}
