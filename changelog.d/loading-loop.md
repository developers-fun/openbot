### Changed

- The loading screen plays a looping video of the plush instead of drawing them each time, so it
  uses less CPU.
- When the account service is unavailable at start, OpenBot stays on the loading screen and tries
  again every 10 seconds. Before, it showed "Service unavailable".
