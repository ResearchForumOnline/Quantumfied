// QF-1 compact frame. The accumulated phase repeats after 16 events.
// Keep a modulo-16 register instead of a separate remainder and phase.
// Sample a nonzero frame when commit is high. A zero frame emits nothing.
module counter16(input wire clk, input wire reset, input wire accept, output wire [1:0] label);
    reg [3:0] n;
    always @(posedge clk)
        if(reset) n<=0;
        else if(accept) n<=n+1'b1;
    assign label={n[3],n[0]};
endmodule

module compact(input wire clk,input wire reset,input wire accept,input wire finish,
               input wire high,output wire commit,output wire [13:0] frame_word,
               output wire [1:0] label);
    reg [3:0] n;
    always @(posedge clk)
        if(reset) n<=0;
        else if(accept) n<=n+1'b1;
    // Three times m is m plus twice m. Add the parity correction at bit 1.
    wire t=n[2]^n[1];
    wire [2:0] k={n[3]^n[2]^(n[2]&n[1])^(t&n[0]),t^n[0],n[1]};
    assign label={high,n[0]};
    assign commit=finish && !accept && !reset && (k!=0);
    function [13:0] code;
        input [2:0] address;
        begin
            case(address)
                3'd0: code=14'b00111000101101;
                3'd1: code=14'b01110001011001;
                3'd2: code=14'b01100010110101;
                3'd3: code=14'b01000101101101;
                3'd4: code=14'b00001011011101;
                3'd5: code=14'b00010110111001;
                3'd6: code=14'b00101101110001;
                3'd7: code=14'b01011011100001;
                default: code = 0;
            endcase
        end
    endfunction
    assign frame_word=code(k);
endmodule

module equality(input wire clk,input wire reset,input wire accept,input wire finish,input wire high,output wire checked);
    wire a,b,fault;
    wire [13:0] w,v;
    wire [1:0] x,y;
    local_frame ref0(clk,reset,accept,finish,high,a,w,x,fault);
    compact new0(clk,reset,accept,finish,high,b,v,y);
    assign checked=reset || (!fault && x==y && a==b && (!a || w==v));
endmodule
