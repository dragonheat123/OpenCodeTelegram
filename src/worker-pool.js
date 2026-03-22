import { Worker } from "node:worker_threads";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export class WorkerPool {
  constructor({ size, workerData }) {
    this.size = Math.max(1, size ?? Math.max(2, Math.floor(os.cpus().length / 2)));
    this.workerData = workerData;
    this.workers = [];
    this.idleWorkers = [];
    this.queue = [];
    this.callbacks = new Map();
    this.counter = 0;

    for (let i = 0; i < this.size; i += 1) {
      this.#spawnWorker();
    }
  }

  #spawnWorker() {
    const workerPath = path.join(__dirname, "opencode-worker.js");
    const worker = new Worker(workerPath, { workerData: this.workerData });

    worker.on("message", (message) => {
      const { id, ok, result, error } = message;
      const callback = this.callbacks.get(id);
      if (!callback) return;

      this.callbacks.delete(id);
      this.idleWorkers.push(worker);
      this.#drainQueue();

      if (ok) callback.resolve(result);
      else callback.reject(new Error(error || "Worker failed"));
    });

    worker.on("error", (err) => {
      for (const [id, callback] of this.callbacks.entries()) {
        if (callback.worker === worker) {
          this.callbacks.delete(id);
          callback.reject(err);
        }
      }

      this.workers = this.workers.filter((w) => w !== worker);
      this.idleWorkers = this.idleWorkers.filter((w) => w !== worker);
      this.#spawnWorker();
      this.#drainQueue();
    });

    this.workers.push(worker);
    this.idleWorkers.push(worker);
  }

  run(payload) {
    return new Promise((resolve, reject) => {
      const id = `${Date.now()}-${this.counter++}`;
      this.queue.push({ id, payload, resolve, reject });
      this.#drainQueue();
    });
  }

  #drainQueue() {
    while (this.idleWorkers.length > 0 && this.queue.length > 0) {
      const worker = this.idleWorkers.shift();
      const task = this.queue.shift();

      this.callbacks.set(task.id, {
        resolve: task.resolve,
        reject: task.reject,
        worker,
      });

      worker.postMessage({ id: task.id, payload: task.payload });
    }
  }

  async close() {
    await Promise.all(this.workers.map((worker) => worker.terminate()));
  }
}
