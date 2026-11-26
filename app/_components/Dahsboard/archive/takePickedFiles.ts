// Reads the files picked in an <input type="file"> and then clears the input
// (so picking the same file again still fires onChange). The copy MUST be
// taken first: `input.files` is a live FileList that the browser empties as
// soon as `value` is reset — reading it afterwards silently yields nothing.
export function takePickedFiles(input: { files: FileList | null; value: string }): File[] {
  const files = input.files ? Array.from(input.files) : [];
  input.value = "";
  return files;
}
