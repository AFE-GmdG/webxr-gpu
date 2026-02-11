import Event from "./event";

abstract class EventDispatcher {
  abstract dispatch(event: Event): void;
}

export default EventDispatcher;
