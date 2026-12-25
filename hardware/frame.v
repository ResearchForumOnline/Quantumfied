// QF-1 local phase register. Three bits are additional controller state.
// After a reset, sample zero or more events. Sample frame_word only when
// commit is high. The receiving frame sequencer must accept that command.
// A zero frame produces no command. Begin each shot from a zero frame.
module local_frame(input wire clk, input wire reset, input wire accept,
                   input wire finish, input wire measured_high,
                   output wire commit, output wire [13:0] frame_word,
                   output wire [1:0] label, output wire fault);
    wire valid, neg;
    wire [13:0] mag;
    four_controller src(clk,reset,accept,finish,measured_high,valid,neg,mag,label);
    wire allowed = (mag==11602) || (mag==15649);
    assign fault = valid && !allowed;
    wire [2:0] delta = (mag==11602) ? 3'd2 : 3'd3;
    reg [2:0] phase;
    wire [2:0] total = phase + ((valid && allowed) ? (neg ? -delta : delta) : 3'd0);
    always @(posedge clk)
        if(reset) phase<=0;
        else if(accept) phase<=total;
    assign commit = finish && !accept && !reset && !fault && (total!=0);
    // ROM maps 0..7 to V14 eighth-turn payloads. No sign field.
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
    assign frame_word=code(total);
endmodule
module local_test(input wire clk,input wire reset,input wire accept,input wire finish,
                  input wire high,output wire checked);
    wire commit,fault;
    wire [13:0] word;
    wire [1:0] label;
    local_frame dut(clk,reset,accept,finish,high,commit,word,label,fault);
    reg [3:0] n;
    always @(posedge clk)
        if(reset) n<=0;
        else if(accept) n<=n+1'b1;
    wire [2:0] expect_k = (n>>1)*3+n[0]*2;
    wire [13:0] target = (expect_k==0) ? 14'd3629 :
        (expect_k==1) ? 14'd7257 :
        (expect_k==2) ? 14'd6325 :
        (expect_k==3) ? 14'd4461 :
        (expect_k==4) ? 14'd733 :
        (expect_k==5) ? 14'd1465 :
        (expect_k==6) ? 14'd2929 :
        (expect_k==7) ? 14'd5857 : 0;
    assign checked = reset || (!fault && label=={high,n[0]} &&
        (commit==(finish && !accept && (expect_k!=0))) && (!commit || word==target));
endmodule
