// Match the native log reader's supported line size, excluding a CRLF terminator.
// A pending trailing CR may use one extra character until its LF arrives.
// Once a line is too long,
// discard through its newline so a later chunk cannot become a false log event.
export const MAX_LOG_LINE_LENGTH=65536;

export function frameLogLines(text,{partial='',discarding=false}={}){
    const input=String(text??''),lines=[];let dropped=0;
    if(typeof partial!=='string')partial='';
    if(partial.length>MAX_LOG_LINE_LENGTH&&!(partial.length===MAX_LOG_LINE_LENGTH+1&&partial.endsWith('\r'))){partial='';discarding=true;dropped++;}
    let offset=0;
    while(offset<input.length){
        const newline=input.indexOf('\n',offset),end=newline<0?input.length:newline;
        if(discarding){
            if(newline<0)break;
            discarding=false;offset=newline+1;continue;
        }
        const length=partial.length+end-offset;
        const trailingCr=end>offset?input[end-1]==='\r':partial.endsWith('\r');
        if(length-(trailingCr?1:0)>MAX_LOG_LINE_LENGTH){
            partial='';dropped++;discarding=newline<0;
        }else if(newline>=0){
            const line=partial+input.slice(offset,end);
            lines.push(trailingCr?line.slice(0,-1):line);partial='';
        }else partial+=input.slice(offset,end);
        if(newline<0)break;
        offset=newline+1;
    }
    return {lines,partial,discarding,dropped};
}
