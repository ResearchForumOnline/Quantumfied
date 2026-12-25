// E4. A command is sampled on each accepted event completing a block.
// Pulsing finish instead of accept emits just the residual phase.
// Deliver one finish, wait for the readout and reset before another stream.
// The magnitude field is a V14 word in units of five degrees.
module four_controller(input wire clk, input wire reset, input wire accept,
                       input wire finish, input wire measured_high,
                       output wire valid, output wire negative,
                       output wire [13:0] magnitude, output wire [1:0] label);
  reg [1:0] r;
  always @(posedge clk) begin
    if (reset) r <= 0;
    else if (accept) r <= r + 1'b1;
  end
  // If both requests arrive together the accepted event takes priority.
  wire flush = finish & ~accept;
  assign valid = ~reset & ((accept & (&r)) | (flush & (|r)));
  assign negative = &r;
  assign magnitude = (flush & r[1]) ? 14'd15649 : 14'd11602;
  assign label = {measured_high,r[0]};
endmodule

module four_test(input wire clk, input wire reset, input wire accept,
                 input wire finish, input wire high, output wire checked);
  wire valid,negative;
  wire [13:0] mag;
  wire [1:0] label;
  reg [7:0] n;
  reg [2:0] phase;
  four_controller dut(clk,reset,accept,finish,high,valid,negative,mag,label);
  // E phase in eighth turns. The low three bits implement reduction mod 8.
  wire [2:0] reference = (n >> 1) * 3 + n[0] * 2;
  wire [2:0] span = (mag == 14'd11602) ? 3'd2 : 3'd3;
  wire [2:0] step = negative ? -span : span;
  wire [2:0] at_finish = phase + (valid ? step : 3'd0);
  always @(posedge clk) begin
    if (reset) begin n <= 0; phase <= 0; end
    else if (accept) begin
      n <= n+1'b1;
      if (valid) phase <= phase+step;
    end
  end
  // In this verification harness finish is a query before reset.
  // Ignore coincident accept and finish, outside the interface contract.
  assign checked = reset || (accept && finish) ||
      ((label == {high,n[0]}) &&
       (!valid || (mag == 14'd11602 || mag == 14'd15649)) &&
       (!finish || (at_finish == reference)));
endmodule
