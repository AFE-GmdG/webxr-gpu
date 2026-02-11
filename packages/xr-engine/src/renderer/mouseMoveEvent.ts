import Event from "../core/events/event";
import EventType from "../core/events/eventType";

class MouseMoveEvent extends Event {
  #canvasX: number;
  #canvasY: number;

  get canvasX() { return this.#canvasX; }
  protected set canvasX(value: number) { this.#canvasX = value; }
  get canvasY() { return this.#canvasY; }
  protected set canvasY(value: number) { this.#canvasY = value; }

  constructor(canvasX: number, canvasY: number) {
    super(EventType.MouseMoveEvent);
    this.#canvasX = canvasX;
    this.#canvasY = canvasY;
  }
}

export default MouseMoveEvent;
