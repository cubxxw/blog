// Transfer one complete board at a time. Even a partial head start is usable.
import { JIANGNAN_BOARDS, sampleBoard } from './jiangnan-boards.mjs';

for (const board of JIANGNAN_BOARDS) {
  const bytes = sampleBoard(board);
  self.postMessage(bytes, [bytes.buffer]);
}
self.close();
