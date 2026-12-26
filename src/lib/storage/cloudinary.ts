import { v2 as cloudinary } from "cloudinary";
import {
  assertValidStorageKey,
  contentTypeForKey,
  type PutOptions,
  type StorageProvider,
  type StoredObject,
  type UploadRequest,
  type UploadTicket,
  type Visibility,
} from "./types";

/**
 * Production storage. Images and PDFs are Cloudinary "image" resources, videos are "video"; private files are
 * "authenticated", so they open only through a signed link that expires (SEC-07).
 * PDFs need "Allow delivery of PDF and ZIP files" switched on in Cloudinary → Settings → Security.
 *
 * Our key keeps its extension ("vendor-documents/ab12.pdf"); Cloudinary keeps the name and the
 * format apart, so the key is split here and nowhere else.
 */
export interface CloudinaryOptions {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

export function splitKey(key: string): { publicId: string; format: string } {
  assertValidStorageKey(key);
  const dot = key.lastIndexOf(".");
  if (dot <= key.lastIndexOf("/") + 1) throw new RangeError(`storage key "${key}" has no extension`);
  return { publicId: key.slice(0, dot), format: key.slice(dot + 1) };
}

const resourceType = (format: string): "image" | "video" => (format === "mp4" || format === "webm" ? "video" : "image");
const deliveryType = (visibility: Visibility) => (visibility === "private" ? "authenticated" : "upload");

export function createCloudinaryProvider(options: CloudinaryOptions): StorageProvider {
  cloudinary.config({
    cloud_name: options.cloudName,
    api_key: options.apiKey,
    api_secret: options.apiSecret,
    secure: true,
  });

  const linkFor = (key: string, expiresInSeconds: number): string => {
    const { publicId, format } = splitKey(key);
    return cloudinary.utils.private_download_url(publicId, format, {
      resource_type: resourceType(format),
      type: "authenticated",
      expires_at: Math.floor(Date.now() / 1000) + expiresInSeconds,
    });
  };
  const plainUrl = (key: string): string => {
    const { publicId, format } = splitKey(key);
    return cloudinary.url(publicId, { resource_type: resourceType(format), type: "upload", format, secure: true });
  };

  return {
    name: "cloudinary",

    async put(body: Uint8Array, put: PutOptions): Promise<StoredObject> {
      const { publicId, format } = splitKey(put.key);
      await new Promise<void>((resolve, reject) => {
        cloudinary.uploader
          .upload_stream(
            {
              public_id: publicId,
              resource_type: resourceType(format),
              type: deliveryType(put.visibility),
              overwrite: false,
              allowed_formats: [format],
            },
            (error) => (error ? reject(new Error(`Cloudinary upload failed: ${error.message}`)) : resolve()),
          )
          .end(Buffer.from(body));
      });
      return { key: put.key, visibility: put.visibility, contentType: put.contentType, bytes: body.byteLength };
    },

    publicUrl(key: string): string {
      return plainUrl(key);
    },

    async signedUrl(key: string, expiresInSeconds: number): Promise<string> {
      return linkFor(key, expiresInSeconds);
    },

    async delete(key: string, visibility: Visibility): Promise<void> {
      const { publicId, format } = splitKey(key);
      await cloudinary.uploader.destroy(publicId, {
        resource_type: resourceType(format),
        type: deliveryType(visibility),
        invalidate: true,
      });
    },

    async read(key: string, visibility: Visibility): Promise<Uint8Array | null> {
      const response = await fetch(visibility === "private" ? linkFor(key, 60) : plainUrl(key));
      if (response.status === 404) return null;
      if (!response.ok) throw new Error(`Cloudinary did not send a file (${response.status})`);
      return new Uint8Array(await response.arrayBuffer());
    },

    /** Every field is part of the signature, so the browser cannot change the name, type or format. */
    async createUpload(request: UploadRequest): Promise<UploadTicket> {
      const { publicId, format } = splitKey(request.key);
      const signed = {
        allowed_formats: format,
        overwrite: "false",
        public_id: publicId,
        timestamp: String(Math.floor(Date.now() / 1000)),
        type: deliveryType(request.visibility),
      };
      return {
        url: `https://api.cloudinary.com/v1_1/${encodeURIComponent(options.cloudName)}/${resourceType(format)}/upload`,
        fields: {
          ...signed,
          api_key: options.apiKey,
          signature: cloudinary.utils.api_sign_request(signed, options.apiSecret),
        },
      };
    },

    /** Asks Cloudinary itself; what the browser says about its upload is not trusted. */
    async inspect(key: string, visibility: Visibility) {
      const { publicId, format } = splitKey(key);
      try {
        const found = (await cloudinary.api.resource(publicId, {
          resource_type: resourceType(format),
          type: deliveryType(visibility),
        })) as { bytes: number; format: string };
        return { bytes: found.bytes, contentType: contentTypeForKey(`file.${found.format}`) };
      } catch (error) {
        const status = (error as { error?: { http_code?: number } } | null)?.error?.http_code;
        if (status === 404) return null;
        throw new Error(`Cloudinary did not answer about an upload (${status ?? "no status"})`);
      }
    },
  };
}
