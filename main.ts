// Whitespace squeezer: reads the one file /input/<id>.in, writes /output/<id>.out.
// No import here: an ES module costs about 7 ms more to start than require does.
require('./squeeze.cjs').main();
