import Event from "../core/events/event";
import EventType from "../core/events/eventType";

class ResizeCanvasEvent extends Event {
  #width: number;
  #height: number;

  get width() { return this.#width; }
  get height() { return this.#height; }

  constructor(width: number, height: number) {
    super(EventType.WindowResizeEvent);
    this.#width = width;
    this.#height = height;
  }

}

export default ResizeCanvasEvent;
