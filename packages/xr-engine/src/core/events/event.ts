import EventType from "./eventType";

abstract class Event {
  #eventType: EventType;
  #isConsumed: boolean;

  get eventType() { return this.#eventType; }
  get isConsumed() { return this.#isConsumed; }

  constructor(eventType: EventType) {
    this.#eventType = eventType;
    this.#isConsumed = false;
  }

  consume() {
    this.#isConsumed = true;
  }
}

export default Event;
