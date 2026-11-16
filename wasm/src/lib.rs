//! AVIF encoder for PixelSave, compiled to `wasm32-unknown-unknown`.
//!
//! Plain C ABI, no wasm-bindgen: the JavaScript side is `src/lib/avif.worker.ts`.
//! The module imports nothing from JavaScript.

use ravif::{Encoder, Img, RGBA8};

/// Reserves `len` bytes for the caller to fill. Pass them to `encode` (which frees them)
/// or free them with `dealloc`.
#[unsafe(no_mangle)]
pub extern "C" fn alloc(len: usize) -> *mut u8 {
    let mut buf = Vec::<u8>::with_capacity(len);
    let ptr = buf.as_mut_ptr();
    std::mem::forget(buf);
    ptr
}

/// Frees memory from `alloc`, or a buffer returned by `encode`.
///
/// # Safety
/// `ptr` and `len` must come from `alloc(len)`, or from `encode` with
/// `len` = 4 + the length stored in the buffer's first 4 bytes.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn dealloc(ptr: *mut u8, len: usize) {
    drop(unsafe { Vec::from_raw_parts(ptr, 0, len) });
}

/// Encodes `width * height` RGBA pixels (straight alpha, as canvas `getImageData` returns them)
/// and frees the input. `quality` is 1-100, `speed` 1 (slow, smaller) to 10 (fast).
///
/// Returns a buffer of `[u32 little-endian length][AVIF file]`, or null on failure.
///
/// # Safety
/// `pixels` must come from `alloc(width * height * 4)`, filled by the caller.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn encode(
    pixels: *mut u8,
    width: usize,
    height: usize,
    quality: f32,
    speed: u8,
) -> *mut u8 {
    let len = width * height * 4;
    let input = unsafe { Vec::from_raw_parts(pixels, len, len) };
    // RGBA8 is four u8 fields with alignment 1, so the bytes can be read as pixels.
    let rgba = unsafe { std::slice::from_raw_parts(input.as_ptr().cast::<RGBA8>(), width * height) };
    let result = Encoder::new()
        .with_quality(quality)
        .with_alpha_quality(quality)
        .with_speed(speed)
        .encode_rgba(Img::new(rgba, width, height));
    drop(input);
    let Ok(image) = result else {
        return std::ptr::null_mut();
    };
    let file = image.avif_file;
    let mut out = Vec::with_capacity(4 + file.len());
    out.extend_from_slice(&(file.len() as u32).to_le_bytes());
    out.extend_from_slice(&file);
    // A boxed slice has capacity == length, which `dealloc` relies on.
    Box::into_raw(out.into_boxed_slice()).cast::<u8>()
}
