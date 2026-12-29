"use client";

import { useEffect, useState } from "react";

/**
 * Image source for a photo field that holds either a just-picked File or a
 * saved URL. The File wins; its object URL is revoked when the file changes
 * or the component unmounts.
 */
export function usePhotoSrc(file: File | string | null | undefined, savedUrl?: string | null): string | null {
    const [fileUrl, setFileUrl] = useState<string | null>(null);

    useEffect(() => {
        if (!(file instanceof File)) {
            setFileUrl(null);
            return;
        }
        const url = URL.createObjectURL(file);
        setFileUrl(url);
        return () => URL.revokeObjectURL(url);
    }, [file]);

    if (fileUrl) return fileUrl;
    if (typeof file === "string" && file) return file;
    return savedUrl || null;
}
