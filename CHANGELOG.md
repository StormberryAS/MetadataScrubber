# Changelog

MetadataScrubber for Android, newest first. The release text of each version, which GitHub Releases and Zapstore show, is in `fastlane/metadata/android/en-US/changelogs/<versionCode>.txt` (from 0.0.2). The app runs the same files as the website, metadata.stormberry.as, which is published from the same repository; from 1.0.0 the Google Play edition (`no.stormberry.metadatascrubber.play`) carries the same version name, with versionCode 1000 plus the one below.

## 1.2.1 (versionCode 10), 2026-12-03

- **The app icon is now also in the app as ordinary icon pictures.** The app had a vector (adaptive) icon only, which store software that reads the icon from the APK, such as Zapstore's, cannot draw. With no icon picture to find, it took the largest picture in the app, a star from a library, and the Zapstore page of 1.2.0 shows that star. 1.2.1 adds ten icon pictures (`res/mipmap-mdpi` to `res/mipmap-xxxhdpi`, `ic_launcher.png` and `ic_launcher_round.png`), cut from the store icon by `android/tools/build-legacy-icons.py` (Pillow only; the same input gives the same bytes) and pinned in `android/tools/legacy-icons.sha256`. They are committed files, not made by the build, so the build stays reproducible. Phones show the same icon as before: Android 7.x still draws the vector icon, and Android 8 and later the adaptive icon. The new pictures are for store software that reads the icon from the APK.
- The app bundles the website as it now stands: the list of Stormberry apps at the foot of the page now includes Twinlit, right after UsernameGenerator (website commit 55b6d45 of 2026-11-30).
- Nothing else changes: the app's code is the same as in 1.2.0, and so are its permissions, one (the camera) and no internet access.

## 1.2.0 (versionCode 9), 2026-11-30

- **Edit the picture.** "Crop the picture" is now one of two tools under a tick box called Edit the picture: **Crop** (as before; it stays off until you tick it, so a person who only hides parts is not cropped) and **Hide parts**. Both apply together, and both need one picture at a time.
- **Hide parts** paints solid squares and circles, any one emoji, or a brush over a face, a number plate or anything else you do not want shown. Colours: Black, White, Grey or any colour from the colour picker. Emoji: type or paste one, or pick from eight. Tap or drag on the picture to add, drag to move, pinch or use the Size slider to resize (the brush's slider is its width), Undo, Remove all, and a list of the hidden areas with Select and Delete. With a keyboard, Add in the centre and the arrow keys (Shift to resize, Delete to remove) do the same; Select on the list moves the keys to another part. A new colour also changes the selected shape or stroke.
- It is painted into the picture's pixels when the new file is made, on the same fresh canvas that cropping and resizing already use, so what is under a shape or a brush stroke is gone from the file (an emoji covers only the parts it draws), and no preview image, gain map or second picture of the original can come along. If the new file lists anything that can hold a picture, it is not offered. After the save the page reads the new file back and checks each hidden area against what was drawn; a file that fails the check is not offered either. In a JPEG or WebP the check leaves out the pixels next to a part's edge, where the encoder mixes colours, and a part too small to compare (a thin brush stroke, a small emoji) is said to be too small to check. An emoji this device cannot draw is refused when it is typed.
- No blur and no pixelation, on purpose: both can be partly undone or recognised. An emoji's see-through parts let the picture show through. There is no face detection.
- The texts that said crop now say edit, and the re-save line names hiding parts.
- Android: the in-app camera screen now uses Inter for its three text lines, as the rest of the app does (owed since 1.1.0).
- Still one permission, the camera, and no internet access.

## 1.1.2 (versionCode 8), 2026-11-05

- Lens details in a photo's XMP now have their own amber line, Lens, as lens details from EXIF already had (`aux:Lens`, `aux:LensInfo`, `aux:LensID`, the `exifEX` lens make, model and specification, and the Windows Photo lens fields). Before, they were listed under Camera make and model, so a photo whose XMP named only its lens showed that lens under the camera's label. Nothing was missed: the values were shown and removed with that line. They are still kept unless you tick them, and a lens field that holds anything but a plain name is still the red "Unexpected text in date or device details".
- The code is now TypeScript, compiled to the same JavaScript the app and the website run; the move itself changes nothing you see or use. The compiled files are committed and marked as generated, and the build checks that each one is exactly what its TypeScript compiles to; the repository holds no other JavaScript but the shared first-run notice.
- The app bundles the website as it now stands: the list of Stormberry apps at the foot of the page now includes GDPRLetterBuilder, and EclipseTracker follows MoonApp. The website's new Google Play button is not shown in the app.
- Still one permission, the camera, and no internet access.

## 1.1.1 (versionCode 7), 2026-10-30

- Save writes the new file over an existing one whole, or not at all. The app first asks the storage app to write and truncate (`"wt"`). A storage app that refuses that gets a plain write (`"w"`), which some storage apps do not truncate; the app then checks that the file is exactly as long as the new picture, and otherwise the save fails, the mixed file is removed and the app says so. Saving over an older, longer file (a Motion Photo, whose video has its own details) can no longer leave that file's end after the clean picture. Either way, a save in which fewer bytes than the new picture's length were written fails too. A file you chose to replace is deleted after a failure only once the app has opened it for writing; before that only an empty file is removed, such as the one the save screen made (`SaveTarget.kt`, the same logic as CheckLink's, with its own tests). Android's own storage accepts `"wt"`, so on most phones nothing changes.
- The app bundles the website as it now stands, among it the engine fix of 16 October 2026: text stored under names such as `constructor`, `__proto__`, `toString` or `valueOf` in PNG text or XMP is now found and removed (such names matched inherited properties of plain objects before). Also bundled: a verse at the head of every page, the iPhone Home Screen icon, CheckLink in the carousel. The JavaScript is now type-checked in development (`npm run typecheck`); the checker is not part of the app.
- Still one permission, the camera, and no internet access.

## 1.1.0 (versionCode 6), 2026-10-12

Take a photo in the app: a simple camera with a shutter, a front or back switch, flash where there is one, and pinch to zoom. The photo is made without a location or device details, is not added to your gallery, and goes straight to Save, Copy and Share. The app now asks for one permission, the camera, and only when you tap Take a photo. It still has no internet access. The app's copy of a shared picture is now deleted after 10 minutes. On the website, phones and tablets get Take a photo too.

## 1.0.1 (versionCode 5), 2026-10-06

The app now has the website's buttons under each new picture. Save only saves. Copy image puts a copy without file details on the clipboard; it can be pasted for 2 minutes, then the app deletes it and says so. Share the new image opens Android's share sheet at once, with the warning always under it. The HDR gain map's note now says it is a second, smaller picture of the scene that may still show what you edited or blurred in another app.

## 1.0.0 (versionCode 4), 2026-10-05

Share with care: the app's Share now warns first that once a picture is online, you cannot take it back. On the website, Share the new image and Copy image (no file details) sit under Save, with the same warning. A note says when your choices may make colours look a little duller and bright areas less vivid on HDR screens. New privacy page, also in the app. Fix: HDR photos from recent iPhones keep their HDR brightness again.

## 0.0.3 (versionCode 3), 2026-10-04

Only red details are ticked to start with; amber (dates, camera, lens, software) is kept unless you tick it, and holds only values of the expected form. Captions, titles, descriptions, keywords, comments and Content Credentials are red, as they can name people. HDR JPEGs and iPhone HEICs keep their gain map and HDR brightness. XMP, IPTC and PNG text that stay are rewritten in a standard form. Green keeps only numbers, fixed words and known profile names.

## 0.0.2 (versionCode 2), 2026-10-03

Details now sit in Red, Amber and Green sections that start closed. Red and amber details are ticked for removal to start with; green is kept. Tick a whole colour at once, or open it to choose single details. The result button now names the file, for example Save image.minimal.jpg.

## 0.0.1 (versionCode 1), 2026-10-03

First Android release: the website's engine in an app, copied byte for byte into the APK and run offline. No permissions at all, no internet access. Pictures come in through the system file picker or a share from your gallery, and the clean copy goes out through Save or Share.
